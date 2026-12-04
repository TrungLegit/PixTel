import type { ItemDef } from "./types";

export const DEFAULT_EVENT_CURRENCY_ID = "chroma_petals";

export interface EventCurrencyDef {
  id: string;
  name: string;
  shortName: string;
  iconColor: string;
  accentColor: string;
  desc: string;
}

export const EVENT_CURRENCIES: Record<string, EventCurrencyDef> = {
  [DEFAULT_EVENT_CURRENCY_ID]: {
    id: DEFAULT_EVENT_CURRENCY_ID,
    name: "Cánh Hoa Sắc Quang",
    shortName: "Cánh Hoa",
    iconColor: "#ff66c4",
    accentColor: "#ffe066",
    desc: "Tiền tệ sự kiện dùng để đổi vật phẩm độc quyền trong Cửa Hàng Sự Kiện.",
  },
};

export interface EventItemDef extends ItemDef {
  eventOnly: true;
  tradable: false;
  eventId?: string;
}

/**
 * Vật phẩm độc quyền Sự Kiện (`eventOnly: true`, `tradable: false`).
 * Được hợp nhất trực tiếp vào `ITEMS` tại `src/data/items.ts` (giữ DAG không vòng lặp).
 */
export const EVENT_EXCLUSIVE_ITEMS: Record<string, EventItemDef> = {
  ev_prism_lantern: {
    id: "ev_prism_lantern",
    name: "Đèn Lồng Lăng Kính",
    category: "equipment",
    rarity: "rare",
    tier: 3,
    slot: "accessory",
    iconKind: "accessory",
    spriteKey: "ring_t3",
    paperDollKey: "acc_ring_t3",
    iconColor: "#ff88dd",
    visualColor: "#ff66c4",
    accentColor: "#ffe066",
    visualStyle: {
      outline: "#1c0a2e",
      primary: "#ff66c4",
      accent: "#ffe066",
      shape: "ring_orb",
    },
    requiredClass: "all",
    biomeTheme: "town",
    dismantleShards: 6,
    dropOnly: true,
    eventOnly: true,
    tradable: false,
    eventId: "ev_chroma_festival_2026",
    passiveId: "chroma_blessing",
    passiveDesc:
      "Quang Đăng Lễ Hội: Tăng +10% Sát thương Nguyên tố và +12% hồi Thể lực khi kích phản ứng.",
    desc: "[Độc Quyền Sự Kiện] Đèn lồng bảy sắc lưu giữ ánh sáng Lễ Hội Sắc Quang Rực Rỡ. Không thể giao dịch.",
    sellPrice: 0,
    baseStats: {
      atk: 11,
      maxHp: 55,
      critRate: 6,
      elementBonus: 12,
    },
  },
  ev_starlight_crest: {
    id: "ev_starlight_crest",
    name: "Huy Hiệu Ánh Sao",
    category: "equipment",
    rarity: "epic",
    tier: 4,
    slot: "helmet",
    iconKind: "helmet",
    spriteKey: "helmet_t4",
    paperDollKey: "helmet_t4",
    iconColor: "#ffe066",
    visualColor: "#ffb833",
    accentColor: "#78f9ff",
    visualStyle: {
      outline: "#1c1208",
      primary: "#ffb833",
      accent: "#78f9ff",
      shape: "crown",
      offsetY: -1,
    },
    requiredClass: "all",
    biomeTheme: "town",
    dismantleShards: 10,
    dropOnly: true,
    eventOnly: true,
    tradable: false,
    eventId: "ev_chroma_festival_2026",
    passiveId: "reaction_amp",
    passiveDesc: "Tinh Tú Cộng Hưởng: +14% Sát thương Phản Ứng Nguyên Tố & +6% Tỉ lệ Crit.",
    desc: "[Độc Quyền Sự Kiện] Vương miện ánh sao phiên bản giới hạn của Lễ Hội Sắc Quang. Không thể giao dịch.",
    sellPrice: 0,
    baseStats: {
      def: 12,
      maxHp: 110,
      critRate: 6,
      elementBonus: 14,
    },
  },
  ev_festival_elixir: {
    id: "ev_festival_elixir",
    name: "Mỹ Tửu Sắc Quang",
    category: "consumable",
    rarity: "epic",
    tier: 4,
    iconKind: "potion",
    spriteKey: "pot_atk_t5",
    iconColor: "#ff66c4",
    visualColor: "#e0389e",
    accentColor: "#ffe066",
    dropOnly: true,
    eventOnly: true,
    tradable: false,
    eventId: "ev_chroma_festival_2026",
    desc: "[Độc Quyền Sự Kiện] Hồi 85% HP & Thể lực, tăng +25% ATK và +12% Crit trong 15s. Không thể giao dịch.",
    sellPrice: 0,
    consumableKind: "chroma_tonic",
    consumableSpec: {
      group: "power",
      hpPct: 0.85,
      staminaPct: 0.85,
      atkPct: 0.25,
      critBonus: 12,
      durationSec: 15,
    },
  },
  ev_chroma_banner_blade: {
    id: "ev_chroma_banner_blade",
    name: "Thánh Kiếm Cờ Lễ Hội",
    category: "equipment",
    rarity: "epic",
    tier: 4,
    slot: "weapon",
    iconKind: "sword",
    spriteKey: "sword_t4",
    paperDollKey: "wpn_sword_t4",
    iconColor: "#ff66c4",
    visualColor: "#ff44aa",
    accentColor: "#ffe066",
    visualStyle: {
      outline: "#1c0a2e",
      primary: "#ff44aa",
      accent: "#ffe066",
      shape: "sovereign",
    },
    requiredClass: "prism_knight",
    biomeTheme: "town",
    dismantleShards: 12,
    dropOnly: true,
    eventOnly: true,
    tradable: false,
    eventId: "ev_chroma_festival_2026",
    weaponSkillId: "ws_seven_prism_arc",
    passiveDesc:
      "Kỹ năng [E] Thất Sắc Kiếm Khí: Phóng dải lụa ánh sáng bảy sắc gây 2.2× sát thương & tăng tốc chạy.",
    desc: "[Độc Quyền Sự Kiện] Thanh kiếm nghi lễ gắn dải lụa bảy sắc của Lễ Hội Sắc Quang Rực Rỡ. Không thể giao dịch.",
    sellPrice: 0,
    baseStats: {
      atk: 33,
      critRate: 12,
      moveSpeed: 6,
      elementBonus: 18,
    },
  },
};
