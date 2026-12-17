import { ENEMIES } from "../data/enemies";
import {
  CLASS_DISPLAY_NAMES,
  ITEMS,
  MERCHANT_STOCK,
  RARITY_INFO,
  canClassEquip,
  createItemInstance,
  getItemTier,
  getTierBadge,
  resolveClassReward,
} from "../data/items";
import { getQuestDef } from "../data/quests";
import {
  ALL_NPCS,
  findNpcById,
  type RegionalNpcDef,
  type RegionalNpcKind,
} from "../data/regionalNpcs";
import type { EquipSlot, ItemDef, ItemInstance, StatBonus } from "../data/types";
import { drawCodixelIcon, onCodixelReady } from "../graphics/codixelAtlas";
import { drawPa1Npc, npcIdToPa1Kind } from "../graphics/npcModels";
import { BACKPACK_UPGRADES, MAX_STASH_SLOTS } from "../systems/inventorySystem";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { getApiBase, hasBackendApi } from "../config/api";
import type { ItemCatalogOverride } from "../net/mailboxTypes";
import { spawnGoldBurst } from "./pixelCoreKit";
import { escapeHtml, renderPixelIcon, type PixelIconName } from "./pixelUiKit";

const OVERRIDES_CACHE_TTL_MS = 15_000;
let itemOverridesCache = new Map<string, ItemCatalogOverride>();
let lastOverridesSyncAt = 0;
let overridesSyncedOnce = false;
let overridesInFlight: Promise<boolean> | null = null;
let overridesSyncSeq = 0;

function publishOverridesGlobal() {
  try {
    (globalThis as { __pixtelItemOverrides?: Map<string, ItemCatalogOverride> }).__pixtelItemOverrides =
      itemOverridesCache;
  } catch {
    // Ignore read-only global environments
  }
}

function overrideSignaturesMatch(
  prev: Map<string, ItemCatalogOverride>,
  next: Map<string, ItemCatalogOverride>
): boolean {
  if (prev.size !== next.size) return false;
  for (const [id, a] of prev) {
    const b = next.get(id);
    if (!b) return false;
    if (
      a.enabled !== b.enabled ||
      a.buyPrice !== b.buyPrice ||
      a.sellPrice !== b.sellPrice ||
      a.tradable !== b.tradable ||
      a.notes !== b.notes
    ) {
      return false;
    }
  }
  return true;
}

export function getItemCatalogOverride(itemId: string): ItemCatalogOverride | undefined {
  return itemOverridesCache.get(itemId);
}

export function getEffectiveBuyPrice(
  def: ItemDef | undefined,
  override = def ? getItemCatalogOverride(def.id) : undefined
): number | null {
  if (!def || override?.enabled === false) return null;
  if (
    override &&
    typeof override.buyPrice === "number" &&
    Number.isFinite(override.buyPrice) &&
    override.buyPrice >= 0
  ) {
    return override.buyPrice;
  }
  if (typeof def.buyPrice === "number" && Number.isFinite(def.buyPrice) && def.buyPrice >= 0) {
    return def.buyPrice;
  }
  return null;
}

export function getEffectiveBaseSellPrice(
  def: ItemDef | undefined,
  override = def ? getItemCatalogOverride(def.id) : undefined
): number {
  if (!def) return 0;
  if (
    override &&
    typeof override.sellPrice === "number" &&
    Number.isFinite(override.sellPrice) &&
    override.sellPrice >= 0
  ) {
    return override.sellPrice;
  }
  return def.sellPrice;
}

export function getEffectiveItemSellValue(item: ItemInstance, fullStack = false): number {
  const def = ITEMS[item.defId];
  if (!def) return 0;
  const baseSell = getEffectiveBaseSellPrice(def);
  if (def.category === "equipment") {
    return baseSell + item.enhanceLevel * 12;
  }
  return baseSell * (fullStack ? item.qty : 1);
}

export async function syncItemCatalogOverrides(force = false): Promise<boolean> {
  if (!hasBackendApi() || typeof fetch !== "function") return false;
  const now = Date.now();
  if (!force && overridesSyncedOnce && now - lastOverridesSyncAt < OVERRIDES_CACHE_TTL_MS) {
    return false;
  }
  if (!force && overridesInFlight) {
    return overridesInFlight;
  }

  const seq = ++overridesSyncSeq;
  const run = (async () => {
    try {
      const base = getApiBase();
      const rawPath = `${base}/api/items/overrides`;
      const url =
        base || typeof window === "undefined" || !window.location?.href
          ? rawPath
          : new URL(rawPath, window.location.href).toString();
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5_000)
          : undefined;
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        ...(signal ? { signal } : {}),
      });
      if (seq !== overridesSyncSeq) return false;
      lastOverridesSyncAt = Date.now();
      overridesSyncedOnce = true;
      if (!response.ok) return false;
      const payload = (await response.json().catch(() => null)) as
        | { overrides?: ItemCatalogOverride[] }
        | ItemCatalogOverride[]
        | null;
      if (seq !== overridesSyncSeq) return false;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.overrides)
          ? payload.overrides
          : null;
      if (!list) return false;

      const nextMap = new Map<string, ItemCatalogOverride>();
      for (const entry of list) {
        if (entry && typeof entry.itemId === "string" && entry.itemId) {
          nextMap.set(entry.itemId, entry);
        }
      }
      const changed = !overrideSignaturesMatch(itemOverridesCache, nextMap);
      itemOverridesCache = nextMap;
      publishOverridesGlobal();
      return changed;
    } catch {
      if (seq === overridesSyncSeq) {
        lastOverridesSyncAt = Date.now();
        overridesSyncedOnce = true;
      }
      return false;
    } finally {
      if (seq === overridesSyncSeq) {
        overridesInFlight = null;
      }
    }
  })();

  overridesInFlight = run;
  return run;
}

export interface RegionalBuffPayload {
  id: string;
  label: string;
  durationSec: number;
  speedPct?: number;
  atkPct?: number;
  critBonus?: number;
  defPct?: number;
  goldPct?: number;
  shieldSec?: number;
  healPct?: number;
}

/**
 * Optional typed bridge for host game methods wired on `PixTelOpenWorldGame`.
 * Keeps `DialogueModalUI` standalone type-safe while progressive map/dungeon hooks evolve.
 */
export interface DialogueGameBridge {
  applyRegionalBuff?: (buff: RegionalBuffPayload) => void;
  buyGoldBlessing?: (kind: "hunter" | "bastion") => { ok: boolean; reason?: string; cost: number };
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

const CANONICAL_WORLD_BOSS_IDS = [
  "boss_xing_warden",
  "boss_blight_root",
  "boss_gilded_null",
  "boss_the_eraser",
] as const;

const EXPANSION_WORLD_BOSS_IDS = [
  "boss_beach_warden",
  "boss_marsh_blight",
  "boss_volcano_null",
  "boss_ice_cave_null",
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

function getNpcHeaderIcon(kind: RegionalNpcKind): PixelIconName {
  switch (kind) {
    case "blacksmith":
    case "smelter":
      return "anvil";
    case "merchant":
      return "coin";
    case "gatekeeper":
      return "shield";
    case "curator":
      return "trophy";
    case "chronicle":
      return "book";
    case "herbalist":
      return "heart";
    case "scout":
      return "compass";
    case "scholar":
    case "pyromancer":
    case "cryomancer":
    case "artisan":
      return "spark";
    default:
      return "quest";
  }
}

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
        <span style="color:#dce4ff">${escapeHtml(label)}</span>
        <span style="color:${color};font-weight:700">${ok ? "✓ ĐẠT" : "✕ THIẾU"} (${cur}${unit} / ${target}${unit})</span>
      </div>
      <div style="height:8px;background:#101224;border:1px solid #353b5e;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${color}"></div>
      </div>
    </div>
  `;
}

function paintDetailedNpcBust(
  ctx: CanvasRenderingContext2D,
  npc: RegionalNpcDef,
  w: number,
  h: number,
  time: number
) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  if (npc.kind === "elder") {
    // Crisp pixel-art bust of Elder Elian scaled inside the circular golden halo
    const scale = w / 48;
    const blink = (Math.floor(time * 2.4) & 3) === 3;
    const px = (x: number, y: number, pw: number, ph: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(
        Math.round(x * scale),
        Math.round(y * scale),
        Math.max(1, Math.round(pw * scale)),
        Math.max(1, Math.round(ph * scale))
      );
    };
    // Back outline silhouette
    px(14, 5, 20, 4, "#150e0a");
    px(11, 9, 26, 19, "#150e0a");
    px(6, 28, 36, 20, "#150e0a");

    // Brown cloak & shoulders
    px(8, 30, 32, 18, "#6e4c34");
    px(10, 29, 28, 19, "#825b3e");
    px(12, 31, 7, 17, "#593b27");
    px(29, 31, 7, 17, "#593b27");
    // Cloak inner tunic + brass clasps
    px(18, 32, 12, 16, "#4d3627");
    px(16, 31, 4, 4, "#a67e49");
    px(28, 31, 4, 4, "#a67e49");

    // Bald crown + warm skin shading
    px(15, 7, 18, 17, "#d99b72");
    px(16, 6, 16, 3, "#eeb48a");
    px(18, 7, 12, 2, "#f8cba8");
    px(14, 11, 20, 11, "#e8aa80");
    // Forehead wrinkle lines
    px(18, 12, 12, 1, "#b87852");
    px(19, 14, 10, 1, "#c4845e");

    // Silver-white side hair tufts & ears
    px(12, 12, 3, 7, "#cfd6e0");
    px(11, 14, 2, 4, "#eef3fa");
    px(33, 12, 3, 7, "#cfd6e0");
    px(35, 14, 2, 4, "#eef3fa");
    px(12, 18, 2, 4, "#c98b63");
    px(34, 18, 2, 4, "#c98b63");

    // Bushy eyebrows + expressive eyes (with gentle frame-3 blink) + nose
    px(16, 16, 5, 2, "#e8edf5");
    px(27, 16, 5, 2, "#e8edf5");
    if (blink) {
      px(17, 19, 3, 1, "#7d4b31");
      px(28, 19, 3, 1, "#7d4b31");
    } else {
      px(17, 18, 3, 2, "#ffffff");
      px(18, 18, 2, 2, "#242e47");
      px(28, 18, 3, 2, "#ffffff");
      px(28, 18, 2, 2, "#242e47");
    }
    px(22, 18, 4, 5, "#c98860");
    px(23, 19, 2, 3, "#edb38c");

    // Full silver-white beard & moustache
    px(14, 22, 20, 4, "#dce2ec");
    px(16, 23, 16, 9, "#eef3fa");
    px(18, 26, 12, 8, "#cfd6e0");
    px(20, 32, 8, 4, "#bcc5d4");
    px(19, 24, 10, 2, "#ffffff");
    px(21, 26, 6, 1, "#7c8596");
    return;
  }

  // Live crisp high-scale animated 2.5D PA1 portrait for Blacksmith, Merchant & ALL 10 Specialists!
  try {
    const pa1Kind = npcIdToPa1Kind(npc.id) ?? npc.kind;
    const drawScale = w >= 88 ? 1.25 : 1;
    drawPa1Npc(ctx, pa1Kind, {
      x: Math.round(w / 2),
      y: h - 6,
      facing: 1,
      drawScale,
      rigScale: 1.15,
      time,
      accentHex: npc.accent,
    });
  } catch {
    ctx.clearRect(0, 0, w, h);
  }
}

/**
 * RPG NPC Dialogue Modal:
 * - Origin Town NPCs (Elder Elian, Blacksmith Kael, Merchant Mira) with Admin catalog overrides & retail sell drawer
 * - 10 Functional Regional & Dungeon Sanctum Specialist NPCs
 */
export class DialogueModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private titleEl: HTMLElement;
  private currentNpcId = "npc_elder";
  private typeTimer = 0;
  private typeRafId = 0;
  private portraitRafId = 0;
  private animateGreetingOnce = false;
  private animateScrollOnce = false;
  private customSpeechLine: string | null = null;
  private shopSellView = false;
  private shopOnlyClassGear = true;
  private activeSideTab: "quests" | "in_progress" | "services" = "quests";
  private selectedQuestId: string | null = null;
  private claimedPackKeys = new Set<string>();
  private selectedDungeonTier: 1 | 2 | 3 = 1;
  private activeSanctuaryBlessing: "fury" | "bastion" | "swiftness" | null = null;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-dialogue")!;
    this.titleEl = document.getElementById("dialogue-npc-title")!;
    this.bodyEl = document.getElementById("dialogue-body")!;
    this.bodyEl.classList?.add("pixel-scrollbar");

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

  private _stopPortraitAnim() {
    if (this.portraitRafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(this.portraitRafId);
      this.portraitRafId = 0;
    }
  }

  private _startPortraitAnim(
    portraitCv: HTMLCanvasElement,
    portraitCtx: CanvasRenderingContext2D,
    npc: RegionalNpcDef
  ) {
    this._stopPortraitAnim();
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return;
    let lastBucket = Math.floor((typeof performance !== "undefined" ? performance.now() * 0.001 : this.game.time) * 2.4) & 3;
    const tick = (nowMs: number) => {
      if (this.root.classList.contains("hidden") || !portraitCv.isConnected) {
        this.portraitRafId = 0;
        return;
      }
      const t = Number.isFinite(nowMs) ? nowMs * 0.001 : this.game.time;
      const bucket = Math.floor(t * 2.4) & 3;
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        paintDetailedNpcBust(portraitCtx, npc, portraitCv.width, portraitCv.height, t);
      }
      this.portraitRafId = window.requestAnimationFrame(tick);
    };
    this.portraitRafId = window.requestAnimationFrame(tick);
  }

  private _stopTypewriter() {
    this._stopPortraitAnim();
    if (this.typeTimer) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = 0;
    }
    if (this.typeRafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(this.typeRafId);
      this.typeRafId = 0;
    }
  }

  async syncItemOverrides(force = false): Promise<boolean> {
    return syncItemCatalogOverrides(force);
  }

  setNpc(npcId: string) {
    this.currentNpcId = npcId;
    this.shopSellView = false;
    this.selectedQuestId = null;
    this.customSpeechLine = null;
    const npc = findNpcById(npcId);
    const quests = this.game.quests.getQuestsForNpc(npcId);
    this.activeSideTab = npc?.kind === "merchant" || quests.length === 0 ? "services" : "quests";
    this.animateScrollOnce = true;
    if (!this.root.classList.contains("hidden")) {
      this.render();
    }
  }

  showDialogue(npcId: string) {
    this.show(npcId);
  }

  show(npcId: string) {
    this._stopTypewriter();
    this.currentNpcId = npcId;
    this.shopSellView = false;
    this.selectedQuestId = null;
    this.customSpeechLine = null;
    const npc = findNpcById(npcId);
    const quests = this.game.quests.getQuestsForNpc(npcId);
    this.activeSideTab = npc?.kind === "merchant" || quests.length === 0 ? "services" : "quests";
    this.animateGreetingOnce = true;
    this.animateScrollOnce = true;
    this.root.classList.remove("hidden");
    sfx.playNpcVoice(npcId, "a", this.game.player.classId);
    this.render();

    if (npc?.kind === "merchant") {
      void this.syncItemOverrides().then((changed) => {
        if (changed && !this.root.classList.contains("hidden") && this.currentNpcId === npcId) {
          this.render();
        }
      });
    }
  }

  hide() {
    this._stopTypewriter();
    this.shopSellView = false;
    this.customSpeechLine = null;
    this.root.classList.add("hidden");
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

  private _canFitQuestRewards(items: readonly { defId: string; qty: number }[]): boolean {
    const inv = this.game.inv;
    let bagLen = inv.bag.length;
    const bagStackDefs = new Set(
      inv.bag.filter((b) => ITEMS[b.defId]?.category !== "equipment").map((b) => b.defId)
    );
    let stashLen = inv.stash.length;
    const stashStackDefs = new Set(
      inv.stash.filter((s) => ITEMS[s.defId]?.category !== "equipment").map((s) => s.defId)
    );

    for (const ri of items) {
      const def = ITEMS[ri.defId];
      if (!def || ri.qty <= 0) continue;
      if (def.category !== "equipment") {
        if (bagStackDefs.has(ri.defId)) continue;
        if (bagLen < inv.bagCapacity) {
          bagLen += 1;
          bagStackDefs.add(ri.defId);
          continue;
        }
        if (stashStackDefs.has(ri.defId)) continue;
        if (stashLen < MAX_STASH_SLOTS) {
          stashLen += 1;
          stashStackDefs.add(ri.defId);
          continue;
        }
        return false;
      }
      for (let i = 0; i < ri.qty; i++) {
        if (bagLen < inv.bagCapacity) {
          bagLen += 1;
        } else if (stashLen < MAX_STASH_SLOTS) {
          stashLen += 1;
        } else {
          return false;
        }
      }
    }
    return true;
  }

  private _depositRewardToStash(defId: string, qty: number) {
    const def = ITEMS[defId];
    if (!def || qty <= 0) return;
    if (def.category !== "equipment") {
      const existing = this.game.inv.stash.find((s) => s.defId === defId);
      if (existing) {
        existing.qty += qty;
        return;
      }
    }
    if (this.game.inv.stash.length < MAX_STASH_SLOTS) {
      this.game.inv.stash.push(createItemInstance(defId, qty, 0));
    }
  }

  private _getDefeatedBossSet(): Set<string> {
    const bridged = this._bridge().getDefeatedBossIds?.();
    if (bridged) return new Set(bridged);
    return new Set(this.game.defeatedBossIds ?? []);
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
      const outTier = getItemTier(outDef);
      const inputChips = offer.inputs
        .map((inp) => {
          const cur = inv.countItem(inp.defId);
          const ok = cur >= inp.qty;
          const name = ITEMS[inp.defId]?.name ?? inp.defId;
          return `<span style="color:${ok ? "#44ee88" : "#ff8899"}">${escapeHtml(name)}: ${cur}/${inp.qty}</span>`;
        })
        .join(" · ");
      const ownedOut = inv.countItem(primaryOut.defId);

      html += `
        <div class="pixel-card shop-item tier-${outTier}" ${outDef ? `data-review-def="${outDef.id}"` : ""} style="border-color:${offer.accent}">
          <div class="shop-item-top">
            ${
              outDef
                ? `<div class="item-well tier-${outTier} rarity-${outDef.rarity}"><canvas class="px-item-icon" width="32" height="32" data-icon-def="${outDef.id}" data-icon-enh="0"></canvas></div>`
                : ""
            }
            <div class="shop-item-info">
              <div style="color:${offer.accent};font-weight:700;font-size:14px">${escapeHtml(offer.title)}</div>
              <div class="shop-desc">${escapeHtml(offer.desc)}</div>
              ${inputChips ? `<div style="font-size:12px;margin-top:4px">${inputChips}</div>` : ""}
            </div>
          </div>
          <div class="shop-item-foot">
            <span class="shop-owned-pill">Đang có: <b>${ownedOut}</b></span>
            <button type="button" class="px-btn sm ${canCraft ? "good is-affordable" : "disabled is-unaffordable"}" data-barter-id="${offer.id}">${escapeHtml(offer.actionLabel)}</button>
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
        <div class="pixel-card quest-card" style="border-color:${offer.accent}">
          <div class="quest-card-top">
            <b style="color:${offer.accent};font-size:14px">✦ ${escapeHtml(offer.title)}</b>
            <button type="button" class="px-btn sm ${canPay ? "primary is-affordable" : "disabled is-unaffordable"}" data-buff-id="${offer.id}">${escapeHtml(offer.actionLabel)}</button>
          </div>
          <div class="shop-desc">${escapeHtml(offer.desc)}</div>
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
      <div class="section-hdr">${renderPixelIcon("shield", 14)} KIỂM ĐỊNH THÁNH ĐIỆN KHẢO NGHIỆM</div>
      <div class="pixel-card quest-card" style="border-color:${allPass ? "#44ee88" : "#ff9b42"}">
        <div class="quest-card-top">
          <b style="color:${allPass ? "#44ee88" : "#ffe066"};font-size:14px">
            ${allPass ? "✓ ĐỦ CHUẨN BƯỚC VÀO THÁNH ĐIỆN" : "🔒 CHƯA ĐẠT NGƯỠNG KHẢO NGHIỆM"}
          </b>
          <button type="button" class="px-btn sm primary" data-action="open-stats">📊 MỞ CHỈ SỐ [I]</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
          ${checks.map((c) => renderProgressBar(c.label, c.cur, c.target)).join("")}
        </div>
      </div>
      <div class="section-hdr">${renderPixelIcon("bag", 14)} QUÀ TIẾP TẾ CHIẾN DỊCH (NHẬN 1 LẦN Ở LV >= 10)</div>
      <div class="pixel-card quest-card" style="border-color:${canClaimPack ? "#5ef2ff" : "#383e5e"}">
        <div class="quest-card-top">
          <div>
            <b style="color:#5ef2ff;font-size:14px">🎒 Túi Tiếp Tế Thủ Vệ Veyra</b>
            <div class="shop-desc">Gồm 2 Bình Máu Sắc Độ (T2) + 2 Nước Khoáng Bạc Hà (T1) để sẵn sàng tiến vào Thánh Điện.</div>
          </div>
          ${
            packClaimed
              ? `<span class="bp-owned-tag">✓ ĐÃ NHẬN</span>`
              : `<button type="button" class="px-btn sm ${canClaimPack ? "good" : "disabled"}" data-action="claim-veyra-pack">${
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
      <div class="section-hdr">${renderPixelIcon("compass", 14)} TIẾN ĐỘ ẤN KHỞI HÀNH (town_to_meadow)</div>
      <div class="pixel-card quest-card" style="border-color:${meadowVisited || sealReady ? "#44ee88" : "#6ee787"}">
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
    let html = `<div class="section-hdr">${renderPixelIcon("anvil", 14)} RÈN DÃ CHIẾN (+1 ĐẾN +7 · VÀNG + QUẶNG SẮT / MẢNH LĂNG KÍNH)</div><div class="shop-grid">`;
    for (const s of slots) {
      const item = this.game.inv.equipment[s.slot];
      const def = item ? ITEMS[item.defId] : undefined;
      if (!item || !def) {
        html += `
          <div class="pixel-card shop-item" style="border-color:#383e5e;opacity:0.75">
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
      const tier = getItemTier(def);
      const rColor = RARITY_INFO[def.rarity].color;
      const matText = spec.materials
        .map((m) => {
          const cur = this.game.inv.countItem(m.defId);
          return `<span style="color:${cur >= m.qty ? "#44ee88" : "#ff8899"}">${escapeHtml(ITEMS[m.defId]?.name ?? m.defId)} ${cur}/${m.qty}</span>`;
        })
        .join(" · ");

      html += `
        <div class="pixel-card shop-item tier-${tier} rarity-${def.rarity}" data-review-def="${def.id}" style="border-color:${rColor}">
          <div class="shop-item-top">
            <div class="item-well tier-${tier} rarity-${def.rarity}">
              <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
            </div>
            <div class="shop-item-info">
              <div style="color:${rColor};font-weight:700;font-size:14px">
                ${escapeHtml(def.name)} <span style="color:#ffe066">+${item.enhanceLevel}</span>
              </div>
              <div class="shop-desc">
                ${spec.canEnhance ? `Nâng lên +${spec.nextLevel} · Cần ${spec.goldCost}G` : escapeHtml(spec.reason ?? "")}
              </div>
              ${matText ? `<div style="font-size:12px;margin-top:4px">${matText}</div>` : ""}
            </div>
          </div>
          <div class="shop-item-foot">
            <span class="shop-owned-pill">${s.label}</span>
            ${
              spec.canEnhance
                ? `<button type="button" class="px-btn sm ${canDo ? "good is-affordable" : "disabled is-unaffordable"}" data-field-enhance="${s.slot}">🔨 +${spec.nextLevel} · ${spec.goldCost}G</button>`
                : `<span class="bp-owned-tag">✓ TỐI ĐA +7</span>`
            }
          </div>
        </div>
      `;
    }
    html += `</div>`;
    return html;
  }

  private _renderChronicleBossHtml(): string {
    const bossIds: string[] = [
      ...CANONICAL_WORLD_BOSS_IDS,
      ...EXPANSION_WORLD_BOSS_IDS.filter((id) => Boolean(ENEMIES[id])),
    ];
    const defeated = this._getDefeatedBossSet();
    const defeatedCount = bossIds.filter((id) => defeated.has(id)).length;
    const anyDefeated = defeatedCount > 0 || defeated.size > 0;
    const canResummon = anyDefeated && this.game.inv.gold >= 500;

    const rows = bossIds
      .map((bossId) => {
        const done = defeated.has(bossId);
        const name = ENEMIES[bossId]?.name ?? bossId;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;background:#101224;border:1px solid ${done ? "#44ee88" : "#3a3f62"};font-size:12px">
            <span style="color:#eef3ff;font-weight:700">${escapeHtml(name)}</span>
            <span style="color:${done ? "#44ee88" : "#ff9b42"};font-weight:700">${done ? "✓ ĐÃ HẠ GỤC" : "⚔ CHƯA HẠ GỤC"}</span>
          </div>
        `;
      })
      .join("");

    return `
      <div class="section-hdr">${renderPixelIcon("book", 14)} SỬ KÝ THỦ LĨNH THẾ GIỚI (${defeatedCount}/${bossIds.length})</div>
      <div class="pixel-card quest-card" style="border-color:#c985ff">
        <div style="display:flex;flex-direction:column;gap:6px">${rows}</div>
        <div class="npc-action-row" style="margin-top:8px;justify-content:space-between;align-items:center">
          <span class="shop-desc">Tái triệu hồi toàn bộ Boss đã hạ gục để tiếp tục săn chiến lợi phẩm.</span>
          <button type="button" class="px-btn sm ${canResummon ? "warn is-affordable" : "disabled is-unaffordable"}" data-action="respawn-bosses">
            ${anyDefeated ? "⚡ Tái Triệu Hồi Boss · 500G" : "Chưa có Boss cần triệu hồi"}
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
        <div class="pixel-card quest-card" style="border-color:${active ? t.color : "#383e5e"}">
          <div class="quest-card-top">
            <b style="color:${t.color};font-size:14px">${t.label} (${t.mult})</b>
            <button type="button" class="px-btn sm ${active ? "good" : "primary"}" data-dungeon-tier="${t.tier}">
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
        <div class="pixel-card quest-card" style="border-color:${active ? b.accent : "#383e5e"}">
          <div class="quest-card-top">
            <b style="color:${b.accent};font-size:14px">✦ ${b.title}</b>
            <button type="button" class="px-btn sm ${active ? "good" : "primary"}" data-dungeon-blessing="${b.kind}">
              ${active ? "★ ĐÃ BAN" : "Nhận Chúc Phúc"}
            </button>
          </div>
          <div class="shop-desc">${b.desc}</div>
        </div>
      `;
    }).join("");

    return `
      <div class="section-hdr">${renderPixelIcon("trophy", 14)} TẦNG ĐỘ KHÓ THÁNH ĐIỆN (HIỆN TẠI: TẦNG ${activeTier})</div>
      <div style="display:flex;flex-direction:column;gap:8px">${tierCards}</div>
      <div class="section-hdr">${renderPixelIcon("spark", 14)} CHÚC PHÚC THÁNH ĐIỆN (CHỌN 1 HIỆU ỨNG)</div>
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
      html += `<div class="section-hdr">${renderPixelIcon("spark", 14)} DỊCH VỤ CHUYÊN TRÁCH (Vàng: <b style="color:#ffe066">${this.game.inv.gold} G</b> · Túi: <b style="color:#5ef2ff">${this.game.inv.bag.length}/${this.game.inv.bagCapacity} Ô</b>)</div>`;
    }

    if (npc.kind === "gatekeeper") html += this._renderGatekeeperHtml();
    if (npc.kind === "scout") html += this._renderScoutMeadowHtml();
    if (npc.kind === "smelter") html += this._renderSmelterFieldForgeHtml();
    if (npc.kind === "chronicle") html += this._renderChronicleBossHtml();
    if (npc.kind === "curator") html += this._renderCuratorDungeonHtml();

    if (barterOffers.length > 0) {
      html += `<div class="shop-cat-hdr">⚗ Trao Đổi &amp; Tinh Luyện</div>${this._renderBarterOffersHtml(barterOffers)}`;
    }
    if (buffOffers.length > 0) {
      html += `<div class="shop-cat-hdr">✨ Chúc Phúc &amp; Hỗ Trợ Chiến Đấu</div>${this._renderBuffOffersHtml(buffOffers)}`;
    }
    return html;
  }

  render() {
    this._stopTypewriter();
    const npc = findNpcById(this.currentNpcId) ?? findNpcById("npc_elder") ?? ALL_NPCS[0];
    const npcIcon = getNpcHeaderIcon(npc.kind);

    this.titleEl.innerHTML = `
      <span class="dlg-header-title">
        ${renderPixelIcon(npcIcon, 16)}
        <span class="dlg-title-name" style="color:${npc.accent}">${escapeHtml(npc.name)}</span>
        <small class="dlg-title-role">— ${escapeHtml(npc.role)}</small>
      </span>
    `;

    const heroName = sanitizePlayerName(
      this.game.player.name || this.game.pendingPlayerName,
      DEFAULT_HERO_NAME
    );
    const shouldType = this.animateGreetingOnce;
    this.animateGreetingOnce = false;
    const shouldUnroll = this.animateScrollOnce;
    this.animateScrollOnce = false;

    const npcQuests = this.game.quests.getQuestsForNpc(npc.id);
    const hasServices = npc.kind !== "elder";
    if (this.activeSideTab === "quests" && npcQuests.length === 0 && hasServices) {
      this.activeSideTab = "services";
    }
    const serviceTabLabel =
      npc.kind === "merchant" ? "Cửa hàng" : npc.kind === "blacksmith" ? "Lò rèn" : "Dịch vụ";

    let serviceBodyHtml = "";
    if (npc.kind === "blacksmith") {
      serviceBodyHtml += `
        <div class="npc-action-row">
          <button type="button" class="px-btn primary dlg-forge-cta" data-action="open-forge">
            ${renderPixelIcon("anvil", 14)}
            <span>MỞ MA TRẬN LUYỆN KHÍ (Luyện Trận, Khảm Sắc &amp; Chế Tạo)</span>
          </button>
        </div>
      `;
    }

    // Merchant Mira Shop
    if (npc.kind === "merchant") {
      const bagLen = this.game.inv.bag.length;
      const bagCap = this.game.inv.bagCapacity;
      const isFull = bagLen >= bagCap;
      const isNearFull = !isFull && bagLen >= Math.max(1, bagCap - 4);
      const bagStateCls = isFull ? "is-full" : isNearFull ? "is-near-full" : "";
      const bagWarnBadge = isFull
        ? `<span class="shop-bag-warn-tag">ĐẦY!</span>`
        : isNearFull
          ? `<span class="shop-bag-warn-tag" style="background:#8a5612;border-color:#ffe066">SẮP ĐẦY</span>`
          : "";

      serviceBodyHtml += `
        <div class="pixel-panel shop-status-strip">
          <div class="shop-status-metrics">
            <div class="shop-stat-pill gold-pill">
              ${renderPixelIcon("coin", 16)}
              <span>VÀNG HIỆN CÓ:</span>
              <b class="shop-gold-val">${this.game.inv.gold} G</b>
            </div>
            <div class="shop-stat-pill bag-pill ${bagStateCls}">
              ${renderPixelIcon("bag", 16)}
              <span>KHO ĐỒ:</span>
              <b class="shop-bag-val">${bagLen}/${bagCap} Ô</b>
              ${bagWarnBadge}
            </div>
          </div>
          <div class="shop-status-actions">
            <button type="button" class="px-btn sm warn" data-action="open-quicksell">
              ${renderPixelIcon("coin", 12)} BÁN NHANH (ĐỒ DƯ)
            </button>
            <button type="button" class="px-btn sm ${this.shopSellView ? "primary" : ""}" data-action="toggle-shop-sell">
              ${renderPixelIcon("bag", 12)} ${this.shopSellView ? "ẨN QUẦY BÁN LẺ" : `BÁN LẺ TẠI QUẦY (${bagLen})`}
            </button>
          </div>
        </div>
        <div class="shop-gold-guide-strip">
          <b>${renderPixelIcon("coin", 12)} Lợi ích của Vàng (G):</b>
          <span>Mở Balo 80 ô</span> ·
          <span>Mua Thuốc &amp; Nguyên liệu rèn</span> ·
          <span>Chúc Phúc 5 phút</span> ·
          <span>Cường hóa +1..+10 (Kael)</span> ·
          <span>Mua Chìa Gacha [K]</span>
        </div>
      `;

      // Retail Sell View right under status strip when toggled ON
      if (this.shopSellView) {
        serviceBodyHtml += `<div class="shop-sell-drawer">`;
        serviceBodyHtml += `<div class="shop-cat-hdr" style="margin-top:0;color:#ff8ea3">${renderPixelIcon("coin", 14)} Quầy Thu Mua — Bán Vật Phẩm Trong Túi Đồ (${bagLen}/${bagCap} Ô)</div>`;
        if (bagLen === 0) {
          serviceBodyHtml += `<div class="detail-empty">Túi đồ đang trống, chưa có vật phẩm để bán.</div>`;
        } else {
          serviceBodyHtml += `<div class="shop-grid">`;
          for (const it of this.game.inv.bag) {
            const def = ITEMS[it.defId];
            if (!def) continue;
            const unitSell = getEffectiveItemSellValue(it, false);
            const tier = getItemTier(def);
            const tInfo = getTierBadge(def);
            const rColor = RARITY_INFO[def.rarity].color;
            const enhTxt = it.enhanceLevel > 0 ? ` +${it.enhanceLevel}` : "";
            const qtyTxt = it.qty > 1 ? ` · ×${it.qty}` : "";
            serviceBodyHtml += `
              <div class="pixel-card shop-item tier-${tier} rarity-${def.rarity}" data-review-uid="${it.uid}" style="border-color:${rColor}">
                <div class="shop-item-top">
                  <div class="item-well tier-${tier} rarity-${def.rarity}">
                    <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${it.enhanceLevel}"></canvas>
                  </div>
                  <div class="shop-item-info">
                    <div class="shop-item-title-row" style="color:${rColor}">
                      <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                      <span>${escapeHtml(def.name)}${enhTxt}</span>
                    </div>
                    <div class="shop-desc">Giá thu mua: <b style="color:#ffe066">${unitSell}G</b>${qtyTxt}</div>
                  </div>
                </div>
                <div class="shop-item-foot">
                  <div class="shop-meta-pills">
                    <span class="shop-owned-pill">Trong túi: <b>${it.qty}</b></span>
                  </div>
                  <button type="button" class="px-btn sm ${unitSell > 0 ? "warn" : "disabled"} shop-sell-btn" data-sell-uid="${it.uid}">${renderPixelIcon("coin", 12)} Bán 1 · +${unitSell}G</button>
                </div>
              </div>
            `;
          }
          serviceBodyHtml += `</div>`;
        }
        serviceBodyHtml += `</div>`;
      }

      // Gold Combat Blessings (5 minutes — high-value repeatable Gold sink!)
      const hunterActiveSec = Math.ceil(this.game.player.goldBuffTime ?? 0);
      const bastionActiveSec = Math.ceil(this.game.player.defBuffTime ?? 0);
      const canBuyHunter = this.game.inv.gold >= 120;
      const canBuyBastion = this.game.inv.gold >= 100;
      serviceBodyHtml += `
        <div class="shop-cat-hdr">${renderPixelIcon("spark", 14)} Chúc Phúc Chiến Đấu Bằng Vàng (Hiệu lực 5 Phút)</div>
        <div class="shop-blessing-grid">
          <div class="pixel-card shop-blessing-card" style="border-color:#ffd166">
            <div class="shop-blessing-head">
              <b style="color:#ffe066">✦ Chúc Phúc Săn Báu</b>
              ${hunterActiveSec > 0 ? `<span class="shop-owned-pill" style="color:#44ee88">Đang bật · ${hunterActiveSec}s</span>` : `<span class="shop-owned-pill">5 phút</span>`}
            </div>
            <div class="shop-desc">+15% ATK · +10% Tốc chạy · +10% Crit · <b style="color:#ffe066">+25% Vàng rơi</b> &amp; hồi đầy 100% HP/Thể lực.</div>
            <div class="shop-item-foot">
              <span class="shop-sell-pill">Lý tưởng khi farm quái &amp; săn Boss</span>
              <button type="button" class="px-btn sm ${canBuyHunter ? "good is-affordable" : "disabled is-unaffordable"} shop-buy-btn" data-buy-blessing="hunter">${renderPixelIcon("coin", 12)} Nhận · 120G</button>
            </div>
          </div>
          <div class="pixel-card shop-blessing-card" style="border-color:#5ef2ff">
            <div class="shop-blessing-head">
              <b style="color:#5ef2ff">🛡 Chúc Phúc Pháo Đài</b>
              ${bastionActiveSec > 0 ? `<span class="shop-owned-pill" style="color:#44ee88">Đang bật · ${bastionActiveSec}s</span>` : `<span class="shop-owned-pill">5 phút</span>`}
            </div>
            <div class="shop-desc">+25% DEF · Khiên Hộ Thể 12s &amp; hồi đầy 100% HP/Thể lực ngay lập tức.</div>
            <div class="shop-item-foot">
              <span class="shop-sell-pill">Lý tưởng khi đi Boss &amp; Hầm ngục</span>
              <button type="button" class="px-btn sm ${canBuyBastion ? "good is-affordable" : "disabled is-unaffordable"} shop-buy-btn" data-buy-blessing="bastion">${renderPixelIcon("coin", 12)} Nhận · 100G</button>
            </div>
          </div>
        </div>
      `;

      // Backpack Expansion Upgrades (40 -> 50 -> 60 -> 70 -> 80 slots)
      serviceBodyHtml += `<div class="shop-cat-hdr">${renderPixelIcon("bag", 14)} Mở Rộng Balo Hành Trang (Tối đa 80 Ô)</div><div class="backpack-shop-grid">`;
      for (const bp of BACKPACK_UPGRADES) {
        const owned = this.game.inv.backpackTier >= bp.tier;
        const isNext = this.game.inv.backpackTier + 1 === bp.tier;
        const canBuy = isNext && this.game.inv.gold >= bp.price;
        const bpVisualTier = Math.min(5, bp.tier + 1);
        const btn = owned
          ? `<span class="bp-owned-tag">✓ ĐÃ SỞ HỮU</span>`
          : isNext
            ? `<button type="button" class="px-btn sm ${canBuy ? "good is-affordable" : "disabled is-unaffordable"} shop-buy-btn" data-buy-backpack="${bp.tier}">${renderPixelIcon("coin", 12)} Mua · ${bp.price}G</button>`
            : `<span class="bp-lock-tag">${renderPixelIcon("lock", 12)} Cần Balo cấp ${bp.tier - 1}</span>`;
        serviceBodyHtml += `
          <div class="pixel-card backpack-card ${owned ? "owned" : isNext ? "next" : "locked"}" style="border-color:${owned ? "#44ee88" : bp.color}">
            <div class="item-well tier-${bpVisualTier}" style="--tier-color:${owned ? "#44ee88" : bp.color}">
              <canvas class="bp-icon-cv" data-bp-icon="${bp.iconKey}" width="32" height="32"></canvas>
            </div>
            <div class="bp-info">
              <div class="bp-head-row">
                <span class="tier-pill" style="color:${bp.color};background:#0b0d1b">T${bp.tier}</span>
                <span class="bp-name" style="color:${bp.color}">${escapeHtml(bp.name)}</span>
              </div>
              <div class="bp-desc">${escapeHtml(bp.desc)}</div>
            </div>
            <div class="bp-act">${btn}</div>
          </div>
        `;
      }
      serviceBodyHtml += `</div>`;

      const isEnabledShopItem = (id: string): boolean => {
        const def = ITEMS[id];
        if (!def) return false;
        const ov = getItemCatalogOverride(id);
        if (ov?.enabled === false) return false;
        return getEffectiveBuyPrice(def, ov) !== null;
      };

      const allShopEquipIds = MERCHANT_STOCK.filter(
        (id) => ITEMS[id]?.category === "equipment" && isEnabledShopItem(id)
      );
      const visibleShopEquipIds = this.shopOnlyClassGear
        ? allShopEquipIds.filter((id) => {
            const d = ITEMS[id];
            return d ? canClassEquip(d, this.game.player.classId) : false;
          })
        : allShopEquipIds;

      const groups: { title: string; icon: PixelIconName; ids: string[]; isEquip?: boolean }[] = [
        {
          title: "Dược Phẩm & Bùa Hộ Mệnh",
          icon: "heart",
          ids: MERCHANT_STOCK.filter(
            (id) =>
              ITEMS[id]?.category === "consumable" &&
              ITEMS[id]?.consumableKind !== "rename_ticket" &&
              isEnabledShopItem(id)
          ),
        },
        {
          title: "Nguyên Liệu Rèn & Bột Sắc Tố",
          icon: "anvil",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "material" && isEnabledShopItem(id)),
        },
        {
          title: "Vũ Khí & Trang Bị",
          icon: "sword",
          ids: visibleShopEquipIds,
          isEquip: true,
        },
        {
          title: "Thẻ Dịch Vụ & Đổi Tên Nhân Vật",
          icon: "pencil",
          ids: MERCHANT_STOCK.filter(
            (id) => ITEMS[id]?.consumableKind === "rename_ticket" && isEnabledShopItem(id)
          ),
        },
      ];

      for (const g of groups) {
        if (g.ids.length === 0) continue;
        const filterBtn = g.isEquip
          ? `<button type="button" class="px-btn sm ${this.shopOnlyClassGear ? "primary" : ""} shop-class-filter-btn" data-action="toggle-shop-class-filter">${this.shopOnlyClassGear ? `✓ Đúng hệ (${visibleShopEquipIds.length})` : `Mọi hệ (${allShopEquipIds.length})`}</button>`
          : "";
        serviceBodyHtml += `<div class="shop-cat-hdr shop-cat-hdr-row"><span>${renderPixelIcon(g.icon, 14)} ${g.title}</span>${filterBtn}</div><div class="shop-grid">`;
        for (const id of g.ids) {
          const def = ITEMS[id];
          if (!def) continue;
          const ov = getItemCatalogOverride(id);
          if (ov?.enabled === false) continue;
          const buyPrice = getEffectiveBuyPrice(def, ov);
          if (buyPrice === null) continue;
          const sellPrice = getEffectiveBaseSellPrice(def, ov);
          const owned = this.game.inv.countItem(id);
          const canAfford = this.game.inv.gold >= buyPrice;
          const tier = getItemTier(def);
          const tInfo = getTierBadge(def);
          const rColor = RARITY_INFO[def.rarity].color;
          const usable = def.category !== "equipment" || canClassEquip(def, this.game.player.classId);
          const classBadge =
            def.category === "equipment" && def.requiredClass && def.requiredClass !== "all"
              ? `<span class="shop-class-tag ${usable ? "class-req-ok" : "class-req-bad"}">${usable ? "✓" : "✕"} Hệ: ${escapeHtml(CLASS_DISPLAY_NAMES[def.requiredClass])}</span>`
              : "";
          serviceBodyHtml += `
            <div class="pixel-card shop-item tier-${tier} rarity-${def.rarity}" data-review-def="${def.id}" style="border-color:${rColor}">
              <div class="shop-item-top">
                <div class="item-well tier-${tier} rarity-${def.rarity}">
                  <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="0"></canvas>
                </div>
                <div class="shop-item-info">
                  <div class="shop-item-title-row" style="color:${rColor}">
                    <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                    <span>${escapeHtml(def.name)}</span>
                  </div>
                  ${classBadge ? `<div>${classBadge}</div>` : ""}
                  <div class="shop-desc">${escapeHtml(def.desc)}</div>
                </div>
              </div>
              <div class="shop-item-foot">
                <div class="shop-meta-pills">
                  <span class="shop-owned-pill">Đang có: <b>${owned}</b></span>
                  <span class="shop-sell-pill">Bán: ${sellPrice}G</span>
                </div>
                <button type="button" class="px-btn shop-buy-btn ${canAfford ? "good is-affordable" : "disabled is-unaffordable"}" data-buy="${def.id}">${renderPixelIcon("coin", 12)} <span>Mua · ${buyPrice}G</span></button>
              </div>
            </div>
          `;
        }
        serviceBodyHtml += `</div>`;
      }
    }

    // Build any non-shop regional/specialist service HTML cleanly
    serviceBodyHtml += this._renderSpecialistServices(npc);

    let html = "";
    const folderTabsHtml = hasServices
      ? `
        <div class="dlg-folder-tabs has-services" role="tablist">
          <button type="button" class="dlg-folder-tab ${this.activeSideTab === "quests" ? "active" : ""}" data-dlg-tab="quests" ${npcQuests.length === 0 ? "disabled" : ""}>Nhiệm vụ</button>
          <button type="button" class="dlg-folder-tab ${this.activeSideTab === "in_progress" ? "active" : ""}" data-dlg-tab="in_progress">Đang làm</button>
          <button type="button" class="dlg-folder-tab ${this.activeSideTab === "services" ? "active" : ""}" data-dlg-tab="services">${serviceTabLabel}</button>
        </div>
      `
      : `
        <div class="dlg-folder-tabs" role="tablist">
          <button type="button" class="dlg-folder-tab ${this.activeSideTab === "quests" ? "active" : ""}" data-dlg-tab="quests">Nhiệm vụ</button>
          <button type="button" class="dlg-folder-tab ${this.activeSideTab === "in_progress" ? "active" : ""}" data-dlg-tab="in_progress">Đang làm</button>
        </div>
      `;

    const activeSpeech = this.customSpeechLine ?? npc.greeting;

    if (this.activeSideTab === "services") {
      const sideQuestTriggers = npcQuests
        .map(({ def, state }) => {
          if (state === "completable") {
            return `<button type="button" class="dlg-hidden-trigger" data-turnin="${def.id}">${escapeHtml(def.title)}</button>`;
          }
          if (state === "available") {
            return `<button type="button" class="dlg-hidden-trigger" data-accept="${def.id}">${escapeHtml(def.title)}</button>`;
          }
          return "";
        })
        .join("");

      html = `
        <div class="dlg-services-shell">
          <div class="npc-dialogue-hero">
            <div class="pixel-slot dlg-portrait-pedestal" style="--tier-color:${npc.accent};--npc-accent:${npc.accent}">
              <canvas class="npc-portrait-cv" id="dialogue-npc-portrait" width="96" height="96"></canvas>
            </div>
            <div class="dlg-speech-wrap">
              <div class="pixel-nameplate dlg-npc-nameplate" style="border-color:${npc.accent};color:${npc.accent}">
                <span>${escapeHtml(npc.name)}</span>
                <span class="dlg-nameplate-role">— ${escapeHtml(npc.role)}</span>
              </div>
              <div class="npc-speech pixel-panel ${shouldType ? "" : "is-revealed"}" id="dialogue-speech-box" title="Nhấn để hiện nhanh lời thoại">
                <div class="dlg-speech-line">${this.customSpeechLine ? `<span id="dialogue-greeting-text">${shouldType ? "" : escapeHtml(activeSpeech)}</span>` : `Chào <b style="color:#f4c653">${escapeHtml(heroName)}</b>! "<span id="dialogue-greeting-text">${shouldType ? "" : escapeHtml(activeSpeech)}</span>"`}</div>
                <span class="dlg-advance-tri" aria-hidden="true">▼</span>
              </div>
            </div>
          </div>
          ${npcQuests.length > 0 ? folderTabsHtml : ""}
          ${serviceBodyHtml}
          ${sideQuestTriggers}
        </div>
      `;
    } else {
      // HD Quest Parchment Stage (matches 6_nhiem_vu)
      const trackedAll = (this.game.quests.getTrackedQuests?.() ?? []).map((t) => ({
        def: t.def,
        state: (t.progress.state === "completable" ? "completable" : "active") as "available" | "active" | "completable",
      }));
      const npcInProgress = npcQuests.filter((q) => q.state === "active" || q.state === "completable");
      const npcInProgressIds = new Set(npcInProgress.map((q) => q.def.id));
      const inProgressList = [
        ...npcInProgress,
        ...trackedAll.filter((q) => !npcInProgressIds.has(q.def.id)),
      ];
      const displayQuests = this.activeSideTab === "in_progress" ? inProgressList : npcQuests;

      if (!this.selectedQuestId || !displayQuests.some((q) => q.def.id === this.selectedQuestId)) {
        const pick =
          displayQuests.find((q) => q.state === "completable") ??
          displayQuests.find((q) => q.state === "available") ??
          displayQuests.find((q) => q.state === "active") ??
          displayQuests[0];
        this.selectedQuestId = pick?.def.id ?? null;
      }

      const selected = displayQuests.find((q) => q.def.id === this.selectedQuestId) ?? displayQuests[0];
      let scrollBodyHtml = `
        <div class="dlg-scroll-title">${this.activeSideTab === "in_progress" ? "Chưa có nhiệm vụ đang làm" : "Chưa có ủy thác mới"}</div>
        <div class="dlg-scroll-obj">${this.activeSideTab === "in_progress" ? "Hãy nhận nhiệm vụ ở tab Nhiệm vụ bên phải hoặc mở Sổ [J]!" : "Hãy tiếp tục khám phá thế giới PIXTEL!"}</div>
      `;
      if (selected) {
        const { def, state } = selected;
        const progressEntry = this.game.quests.progress?.[def.id];
        const objLines = def.objectives
          .map((o) => {
            const rawCur = progressEntry?.counts?.[o.id] ?? 0;
            const cur = Math.min(o.required, rawCur);
            const done = state === "completable" || cur >= o.required;
            return `<div class="dlg-scroll-obj ${done ? "is-done" : ""}">${done ? "✓ " : ""}${escapeHtml(o.label)} <span class="dlg-scroll-count">${cur}/${o.required}</span></div>`;
          })
          .join("");
        const speech =
          state === "completable"
            ? def.dialogueComplete
            : state === "active"
              ? def.dialogueActive
              : def.dialogueStart;
        const starterWpnId = resolveClassReward(this.game.player.classId, "starter_weapon");
        const ownsStarterWeapon =
          this.game.inv.equipment.weapon?.defId === starterWpnId ||
          this.game.inv.bag.some((b) => b.defId === starterWpnId) ||
          this.game.inv.stash.some((s) => s.defId === starterWpnId);
        const branchPostDojoIntro =
          def.id === "q_intro_slime" && this.game.tutorialCompleted && ownsStarterWeapon;
        const classItems = branchPostDojoIntro
          ? [{ defId: "mat_prism_shard", qty: 2 }]
          : (def.rewards.classRewards ?? []).map((key) => ({
              defId: resolveClassReward(this.game.player.classId, key),
              qty: 1,
            }));
        const displayGold = def.rewards.gold + (branchPostDojoIntro ? 30 : 0);
        const allRewards = [...classItems, ...(def.rewards.items ?? [])];
        const rewardItemWellsHtml = allRewards
          .map((ri) => {
            const itemDef = ITEMS[ri.defId];
            if (!itemDef) return "";
            const tier = getItemTier(itemDef);
            return `<div class="dlg-reward-well reward-gear tier-${tier} rarity-${itemDef.rarity}" data-review-def="${escapeHtml(itemDef.id)}" title="${escapeHtml(itemDef.name)} ×${ri.qty}">
                <canvas class="px-item-icon" width="30" height="30" data-icon-def="${escapeHtml(itemDef.id)}" data-icon-enh="0"></canvas>
                ${ri.qty > 1 ? `<span class="dlg-rw-qty">×${ri.qty}</span>` : ""}
              </div>`;
          })
          .join("");

        scrollBodyHtml = `
          <div class="dlg-scroll-title">${escapeHtml(def.title)}</div>
          <div class="dlg-scroll-objs">${objLines || `<div class="dlg-scroll-obj">${escapeHtml(speech)}</div>`}</div>
          <div class="dlg-scroll-rewards-block">
            <div class="dlg-scroll-rewards-hdr">Quà:</div>
            <div class="dlg-scroll-rewards-row" style="flex-wrap:wrap">
              <div class="dlg-reward-well reward-exp" title="${def.rewards.xp} EXP">
                <span class="dlg-rw-exp">EXP</span>
                <span class="dlg-rw-qty">${def.rewards.xp}</span>
              </div>
              <div class="dlg-reward-well reward-gold" title="${displayGold} Vàng">
                ${renderPixelIcon("coin", 22)}
                <span class="dlg-rw-qty">${displayGold}G</span>
              </div>
              ${
                rewardItemWellsHtml ||
                `<div class="dlg-reward-well empty" title="Không có trang bị kèm theo">${renderPixelIcon("sword", 20)}<span class="dlg-rw-qty">—</span></div>`
              }
            </div>
          </div>
        `;
      }

      const selectedId = selected?.def.id;
      const hiddenTriggers = npcQuests
        .filter(({ def, state }) => def.id !== selectedId && (state === "completable" || state === "available"))
        .map(({ def, state }) =>
          state === "completable"
            ? `<button type="button" class="dlg-hidden-trigger" data-turnin="${def.id}">${escapeHtml(def.title)}</button>`
            : `<button type="button" class="dlg-hidden-trigger" data-accept="${def.id}">${escapeHtml(def.title)}</button>`
        )
        .join("");

      const ledgerRowsHtml = displayQuests.length
        ? displayQuests
            .map(({ def, state }) => {
              const isSel = selected?.def.id === def.id;
              const badgeIcon = state === "completable" ? "★" : state === "available" ? "!" : "⏳";
              const giverTag =
                this.activeSideTab === "in_progress" && def.giverNpcId !== npc.id
                  ? ` · ${escapeHtml(findNpcById(def.giverNpcId)?.name ?? "")}`
                  : "";
              return `
                <div class="dlg-ledger-row ${isSel ? "is-selected" : ""} state-${state}" data-select-quest="${def.id}">
                  <span class="dlg-ledger-badge">${badgeIcon}</span>
                  <span class="dlg-ledger-title">${escapeHtml(def.title)}${giverTag}</span>
                </div>
              `;
            })
            .join("")
        : `<div class="dlg-ledger-empty">${this.activeSideTab === "in_progress" ? "Chưa có nhiệm vụ đang làm." : "Đã hoàn thành tất cả ủy thác tại đây!"}</div>`;

      const mainCtaHtml =
        selected?.state === "completable"
          ? `<button type="button" class="px-btn mockup-gold-btn dlg-main-cta" data-turnin="${selected.def.id}">TRẢ NHIỆM VỤ</button>`
          : selected?.state === "available"
            ? `<button type="button" class="px-btn mockup-gold-btn dlg-main-cta" data-accept="${selected.def.id}">NHẬN NHIỆM VỤ</button>`
            : `<button type="button" class="px-btn mockup-gold-btn dlg-main-cta" disabled>ĐANG THỰC HIỆN</button>`;

      const isQuestOffer = selected?.state === "available";
      const closeStageBtnHtml = isQuestOffer
        ? `<button type="button" class="px-btn mockup-crimson-btn dlg-decline-btn" data-action="close-dialogue">TỪ CHỐI</button>`
        : `<button type="button" class="px-btn mockup-dark-btn dlg-decline-btn" data-action="close-dialogue" style="background:linear-gradient(180deg,#2a3146 0%,#181c2b 100%);border-color:#68779c;color:#f4f7ff">✕ ĐÓNG</button>`;

      html = `
        <div class="dlg-stage-shell" data-npc-id="${escapeHtml(npc.id)}">
          <div class="dlg-stage-left">
            <div class="dlg-stage-scene">
              <div class="dlg-portrait-col">
                <div class="dlg-portrait-bust-wrap">
                  <canvas class="npc-portrait-cv" id="dialogue-npc-portrait" width="96" height="96"></canvas>
                </div>
                <div class="pixel-nameplate dlg-npc-nameplate">${escapeHtml(npc.name)}</div>
              </div>
              <div class="dlg-quest-scroll-wrap ${shouldUnroll ? "is-unrolling" : ""}">
                <div class="dlg-scroll-roll top"></div>
                <div class="dlg-scroll-paper">${scrollBodyHtml}</div>
                <div class="dlg-scroll-roll bottom"></div>
              </div>
            </div>
            <div class="npc-speech mockup-bronze-panel ${shouldType ? "" : "is-revealed"}" id="dialogue-speech-box" title="Nhấn để hiện nhanh lời thoại">
              <div class="dlg-speech-line">${this.customSpeechLine ? `<span id="dialogue-greeting-text">${shouldType ? "" : escapeHtml(activeSpeech)}</span>` : `Chào <b style="color:#f4c653">${escapeHtml(heroName)}</b>! "<span id="dialogue-greeting-text">${shouldType ? "" : escapeHtml(activeSpeech)}</span>"`}</div>
              <span class="dlg-advance-tri" aria-hidden="true">▼</span>
            </div>
          </div>

          <div class="dlg-side-panel">
            ${folderTabsHtml}
            <div class="dlg-ledger-box pixel-scrollbar">
              ${ledgerRowsHtml}
              ${hiddenTriggers}
            </div>
            <div class="dlg-side-actions">
              ${mainCtaHtml}
              ${closeStageBtnHtml}
            </div>
          </div>
        </div>
      `;
    }

    this.bodyEl.innerHTML = html;
    this.root.classList?.toggle("dlg-is-quest-stage", this.activeSideTab !== "services");
    this.root.classList?.toggle("dlg-is-services", this.activeSideTab === "services");

    const portraitCv = this.bodyEl.querySelector<HTMLCanvasElement>("#dialogue-npc-portrait");
    const portraitCtx = portraitCv?.getContext("2d");
    if (portraitCv && portraitCtx) {
      paintDetailedNpcBust(portraitCtx, npc, portraitCv.width, portraitCv.height, this.game.time);
      this._startPortraitAnim(portraitCv, portraitCtx, npc);
    } else {
      this._stopPortraitAnim();
    }

    this.bodyEl.querySelectorAll<HTMLElement>("[data-dlg-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = (btn.dataset.dlgTab as "quests" | "in_progress" | "services") ?? "quests";
        if (nextTab === "quests" && npcQuests.length === 0) return;
        sfx.playUiClick();
        this.activeSideTab = nextTab;
        this.animateScrollOnce = nextTab !== "services";
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-select-quest]").forEach((row) => {
      row.addEventListener("click", (ev) => {
        if ((ev.target as HTMLElement | undefined)?.closest?.("[data-accept], [data-turnin]")) return;
        sfx.playUiClick();
        const nextQid = row.dataset.selectQuest ?? null;
        this.selectedQuestId = nextQid;
        if (nextQid) {
          const qDef = getQuestDef(nextQid);
          const qState = this.game.quests.getState(nextQid);
          if (qDef) {
            this.customSpeechLine =
              qState === "completable"
                ? qDef.dialogueComplete
                : qState === "active"
                  ? qDef.dialogueActive
                  : qDef.dialogueStart;
            this.animateGreetingOnce = true;
          }
        }
        this.animateScrollOnce = true;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-action='close-dialogue']").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal(null);
      });
    });

    if (shouldType) {
      const greetEl = this.bodyEl.querySelector<HTMLElement>("#dialogue-greeting-text");
      const speechBox = this.bodyEl.querySelector<HTMLElement>("#dialogue-speech-box");
      if (greetEl) {
        const full = activeSpeech;
        const reducedMotion =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reducedMotion || typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
          greetEl.textContent = full;
          speechBox?.classList?.add("is-revealed");
        } else {
          let charProgress = 0;
          let lastIdx = 0;
          let lastVoiceAt = 0;
          let lastTs = 0;
          const finishNow = () => {
            this._stopTypewriter();
            greetEl.textContent = full;
            speechBox?.classList?.add("is-revealed");
          };
          speechBox?.addEventListener("click", finishNow, { once: true });
          const stepType = (ts: number) => {
            if (this.root.classList.contains("hidden")) {
              this._stopTypewriter();
              return;
            }
            const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.008, (ts - lastTs) / 1000)) : 0.016;
            lastTs = ts;
            // ~60 chars/sec crisp 60fps reveal
            charProgress = Math.min(full.length, charProgress + dt * 64);
            const nextIdx = Math.floor(charProgress);
            if (nextIdx !== lastIdx) {
              lastIdx = nextIdx;
              greetEl.textContent = full.slice(0, nextIdx);
              if (ts - lastVoiceAt >= 68) {
                lastVoiceAt = ts;
                const ch = full[nextIdx - 1] ?? "a";
                sfx.playNpcVoice(npc.id, ch, this.game.player.classId);
              }
            }
            if (nextIdx >= full.length) {
              finishNow();
              return;
            }
            this.typeRafId = window.requestAnimationFrame(stepType);
          };
          this.typeRafId = window.requestAnimationFrame(stepType);
        }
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

    this._bindCommonHandlers();
    this._bindSpecialistHandlers(npc);
  }

  private _bindCommonHandlers() {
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
        const ov = getItemCatalogOverride(defId);
        if (!def || ov?.enabled === false) {
          sfx.playForgeFail();
          this.game.uiToast("Vật phẩm này hiện tạm ngừng bán.", "warn");
          return;
        }
        const buyPrice = getEffectiveBuyPrice(def, ov);
        if (buyPrice === null) return;
        if (this.game.inv.gold < buyPrice) {
          sfx.playForgeFail();
          this.game.uiToast("Không đủ Vàng!", "warn");
          return;
        }
        if (!this.game.inv.addItem(defId, 1, 0)) {
          sfx.playForgeFail();
          this.game.uiToast(
            `Túi đồ đã đầy (${this.game.inv.bag.length}/${this.game.inv.bagCapacity})! Hãy mua Balo lớn hơn hoặc cất vào Rương Cá Nhân!`,
            "warn"
          );
          return;
        }
        this.game.inv.gold -= buyPrice;
        sfx.playBuy();
        this.game.saveGame(false);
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

    this.bodyEl.querySelectorAll("[data-action='toggle-shop-sell']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.shopSellView = !this.shopSellView;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-action='toggle-shop-class-filter']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.shopOnlyClassGear = !this.shopOnlyClassGear;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-buy-blessing]").forEach((el) => {
      el.addEventListener("click", () => {
        const kind = (el as HTMLElement).dataset.buyBlessing as "hunter" | "bastion" | undefined;
        if (!kind) return;
        const bridge = this.game as unknown as DialogueGameBridge;
        const res = bridge.buyGoldBlessing?.(kind);
        if (!res || !res.ok) {
          sfx.playForgeFail();
          this.game.uiToast(res?.reason ?? "Không đủ Vàng!", "warn");
          return;
        }
        this.game.refreshHud();
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-sell-uid]").forEach((el) => {
      el.addEventListener("click", () => {
        const uid = (el as HTMLElement).dataset.sellUid;
        if (!uid) return;
        const found = this.game.inv.findByUid(uid);
        if (!found || found.location !== "bag") return;
        const item = found.item;
        const def = ITEMS[item.defId];
        if (!def) return;
        const unitSell = getEffectiveItemSellValue(item, false);
        if (unitSell <= 0) {
          sfx.playForgeFail();
          this.game.uiToast("Vật phẩm này hiện không có giá bán (0G).", "warn");
          return;
        }
        const baseGained = this.game.inv.sellBagItem(uid);
        if (baseGained > 0) {
          if (baseGained !== unitSell) {
            this.game.inv.gold = Math.max(0, this.game.inv.gold + (unitSell - baseGained));
          }
        } else {
          const idx = this.game.inv.bag.findIndex((b) => b.uid === uid);
          if (idx < 0) return;
          this.game.inv.gold += unitSell;
          if (this.game.inv.bag[idx].qty > 1) {
            this.game.inv.bag[idx].qty -= 1;
          } else {
            this.game.inv.bag.splice(idx, 1);
          }
        }
        sfx.playBuy();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(`Đã bán ${def.name}, nhận +${unitSell} G!`, "good");
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-accept]").forEach((el) => {
      el.addEventListener("click", () => {
        const qid = (el as HTMLElement).dataset.accept!;
        if (this.game.quests.acceptQuest(qid)) {
          try {
            const burstTarget = (this.bodyEl.querySelector(".dlg-main-cta") ?? el) as Element;
            spawnGoldBurst(burstTarget, 22);
          } catch {
            // Safe fallback in headless DOM tests
          }
          sfx.playQuestComplete();
          sfx.playUiConfirm();
          this.animateScrollOnce = true;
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
        const qDef = getQuestDef(qid);
        if (!qDef || this.game.quests.getState(qid) !== "completable") return;

        const starterWpnId = resolveClassReward(this.game.player.classId, "starter_weapon");
        const ownsStarterWeapon =
          this.game.inv.equipment.weapon?.defId === starterWpnId ||
          this.game.inv.bag.some((b) => b.defId === starterWpnId) ||
          this.game.inv.stash.some((s) => s.defId === starterWpnId);
        const branchPostDojoIntro =
          qid === "q_intro_slime" && this.game.tutorialCompleted && ownsStarterWeapon;

        const plannedRewardItems: { defId: string; qty: number }[] = [
          ...(qDef.rewards.items ?? []).map((ri) => ({ ...ri })),
          ...(branchPostDojoIntro
            ? [{ defId: "mat_prism_shard", qty: 2 }]
            : (qDef.rewards.classRewards ?? []).map((key) => ({
                defId: resolveClassReward(this.game.player.classId, key),
                qty: 1,
              }))),
        ];

        if (!this._canFitQuestRewards(plannedRewardItems)) {
          sfx.playForgeFail();
          this.game.uiToast(
            `Túi đồ (${this.game.inv.bag.length}/${this.game.inv.bagCapacity}) và Rương Cá Nhân (${this.game.inv.stash.length}/${MAX_STASH_SLOTS}) đều đã đầy! Hãy dọn ít nhất 1 ô trống trước khi trả nhiệm vụ.`,
            "warn"
          );
          return;
        }

        const reward = this.game.quests.turnInQuest(qid, this.game.player.classId);
        if (!reward) return;
        const finalGold = reward.gold + (branchPostDojoIntro ? 30 : 0);
        const finalItems = branchPostDojoIntro
          ? reward.items.map((it) =>
              it.defId === starterWpnId ? { defId: "mat_prism_shard", qty: 2 } : it
            )
          : reward.items;
        try {
          const burstTarget = (this.bodyEl.querySelector(".dlg-main-cta") ?? el) as Element;
          spawnGoldBurst(burstTarget, 28);
        } catch {
          // Safe fallback in headless DOM tests
        }
        this.game.inv.gold += finalGold;
        let movedToStash = false;
        for (const ri of finalItems) {
          const def = ITEMS[ri.defId];
          if (!def || ri.qty <= 0) continue;
          if (def.category === "equipment") {
            for (let i = 0; i < ri.qty; i++) {
              if (!this.game.inv.addItem(ri.defId, 1, 0)) {
                this._depositRewardToStash(ri.defId, 1);
                movedToStash = true;
              }
            }
          } else {
            if (!this.game.inv.addItem(ri.defId, ri.qty, 0)) {
              this._depositRewardToStash(ri.defId, ri.qty);
              movedToStash = true;
            }
          }
        }
        this.game.gainXp(reward.xp);
        sfx.playLevelUp();
        sfx.playQuestComplete();
        this.animateScrollOnce = true;
        this.game.uiToast(`Hoàn thành "${reward.quest.title}"! +${finalGold}G, +${reward.xp} XP!`, "epic");
        if (movedToStash) {
          this.game.uiToast("📦 Túi đồ đầy — phần thưởng nhiệm vụ đã được chuyển vào Rương Cá Nhân!", "warn");
        }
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
