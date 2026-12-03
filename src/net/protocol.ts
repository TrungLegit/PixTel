import type {
  ActiveBossLock,
  AllocatedStats,
  BiomeId,
  CanonicalElement,
  ClassId,
  ElementType,
  EquipSlot,
  InfusableElement,
  ItemInstance,
  MapId,
  QuestProgress,
  Rarity,
  StatAllocKey,
  StatBonus,
} from "../data/types";
import type { HeroAnimState, HeroAttackKind } from "../graphics/paperDoll";
import type { EnemyAnimKind, PlayerHitStyle } from "../world/entities";

export type FacingDir = "down" | "up" | "left" | "right";

export type CoopTransportMode = "webrtc" | "ws";

export const MAX_COOP_PLAYERS = 4;
export const WS_PROTOCOL_VERSION = 2;
export const GATEWAY_CHAT_CHANNELS = ["world", "area", "party", "guild", "whisper"] as const;
export type GatewayChatChannel = (typeof GATEWAY_CHAT_CHANNELS)[number];

export interface GameServerSummary {
  id: string;
  name: string;
  capacity: number;
  onlinePlayers: number;
  status: "available" | "busy" | "full" | "maintenance";
}

export interface GatewayChatMessage {
  id: string;
  channel: GatewayChatChannel;
  serverId: string;
  mapId: string;
  instanceId?: string;
  senderId: string;
  senderName: string;
  recipientName?: string;
  text: string;
  sentAt: number;
}

const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(len = 6): string {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export interface CompactEquipSlot {
  defId: string;
  enh: number;
  inf?: InfusableElement;
}

export interface PlayerNetSnapshot {
  id: string;
  name: string;
  isHost: boolean;
  classId: ClassId;
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  facing: 1 | -1;
  facingDir: FacingDir;
  aimAngle: number;
  downed?: boolean;
  title?: string;
  aura?: string;
  animState: HeroAnimState;
  attackKind: HeroAttackKind;
  attackProgress: number;
  shieldGuard: boolean;
  aegisActive: boolean;
  buffActive: boolean;
  chargePct: number;
  walkTime: number;
  equip: Record<EquipSlot, CompactEquipSlot | null>;
}

export interface EnemyNetSnapshot {
  uid: number;
  defId: string;
  campId: string;
  biome: BiomeId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  bleachShield: number;
  maxBleachShield: number;
  facing: 1 | -1;
  facingDir: FacingDir;
  state: "patrol" | "aggro" | "leash";
  phase: number;
  element: ElementType | null;
  stunTime: number;
  vulnTime: number;
  rootTime: number;
  disruptTime: number;
  enrageBuffTime: number;
  totemChannelTimer: number;
  animKind: EnemyAnimKind;
  animTime: number;
  animDuration: number;
  animAngle: number;
  dashTime: number;
  dashVx: number;
  dashVy: number;
  guardTime: number;
  walkTime: number;
  counterWindupTime?: number;
  counterAngle?: number;
}

export interface TotemNetSnapshot {
  uid: number;
  element: InfusableElement;
  x: number;
  y: number;
  lit: boolean;
}

export type NetGamePacket =
  | {
      type: "hello";
      player: PlayerNetSnapshot;
    }
  | {
      type: "welcome";
      hostId: string;
      roomCode: string;
      waypoints: string[];
      openedChests: string[];
      players: PlayerNetSnapshot[];
      enemies: EnemyNetSnapshot[];
      totems: TotemNetSnapshot[];
      bossLock: ActiveBossLock | null;
    }
  | {
      type: "player_state";
      player: PlayerNetSnapshot;
    }
  | {
      type: "revive_request";
      targetId: string;
    }
  | {
      type: "revive_player";
      targetId: string;
      reviverName: string;
    }
  | {
      type: "party_roster";
      players: PlayerNetSnapshot[];
    }
  | {
      type: "world_state";
      enemies: EnemyNetSnapshot[];
      totems: TotemNetSnapshot[];
      bossLock: ActiveBossLock | null;
    }
  | {
      type: "hit_enemy";
      attackerId: string;
      enemyUid: number;
      rawDamage: number;
      crit: boolean;
      hitPreset: string;
      element?: ElementType;
      kbX: number;
      kbY: number;
      poiseMult: number;
      hitStyle?: PlayerHitStyle;
    }
  | {
      type: "light_totem";
      attackerId: string;
      totemIdx: number;
      element?: ElementType;
    }
  | {
      type: "enemy_killed";
      enemyUid: number;
      defId: string;
      campId: string;
      x: number;
      y: number;
      isBoss: boolean;
      isWorldBoss: boolean;
    }
  | {
      type: "reaction_vfx";
      x: number;
      y: number;
      tag: string;
      color: string;
    }
  | {
      type: "waypoint_unlocked";
      wpId: string;
      wx: number;
      wy: number;
      radiusPx: number;
    }
  | {
      type: "hero_fx";
      playerId: string;
      preset: string;
      x: number;
      y: number;
      angle?: number;
      sfxKind?: "slash" | "charge" | "skill" | "ult" | "dash";
      classId?: ClassId;
      element?: ElementType;
    }
  | {
      type: "ping_beacon";
      playerId: string;
      name: string;
      x: number;
      y: number;
      text: string;
    }
  | {
      type: "chat_message";
      channel: "party";
      senderName: string;
      text: string;
      sentAt: number;
    }
  | {
      type: "peer_left";
      playerId: string;
    };

export interface AuthoritativeProfile {
  userId: string;
  username: string;
  activeClass: ClassId;
  level: number;
  xp: number;
  xpNext: number;
  gold: number;
  hp: number;
  statPoints: number;
  allocatedStats: AllocatedStats;
  respawnWaypointId: string;
  lastMapId: MapId;
  lastX: number;
  lastY: number;
  updatedAt: string;
}

export interface AuthoritativeProgress {
  unlockedElements: CanonicalElement[];
  unlockedWaypoints: string[];
  unlockedMapWaypoints: Partial<Record<MapId, string[]>>;
  discoveredMapIds: MapId[];
  openedChests: Partial<Record<MapId, string[]>>;
  defeatedBossIds: string[];
  worldBossKills: {
    the_eraser: {
      kills: number;
      lastKilledAt: string | null;
      lastShardId: string | null;
    };
  };
  discoveredLore: string[];
  unlockedHiddenItems: string[];
  unlockedHiddenRecipes: string[];
  quests: Record<string, QuestProgress>;
  stats: {
    kills: number;
    mined: number;
    chestsOpened: number;
    bossesDefeated: number;
    reactionsTriggered: number;
  };
  progression: {
    completedTrials: string[];
    chronicleEntries: string[];
    selectedTitle: string;
    selectedAura: string;
  };
}

export interface AuthoritativeCharacterSnapshot {
  isGuest: boolean;
  profile: AuthoritativeProfile;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  bag: ItemInstance[];
  stash: ItemInstance[];
  bagCapacity: number;
  backpackTier: number;
  progress: AuthoritativeProgress;
}

export type AuthoritativeAction =
  | { type: "equip_item"; itemUid: string }
  | { type: "unequip_item"; slot: EquipSlot }
  | { type: "switch_class"; classId: ClassId }
  | { type: "allocate_stat"; stat: StatAllocKey; amount?: number }
  | { type: "respec_stats" }
  | { type: "forge_enhance"; itemUid: string; useCatalyst?: boolean }
  | { type: "forge_infuse"; itemUid: string; element: InfusableElement }
  | { type: "forge_craft"; recipeId: string }
  | { type: "forge_random"; itemUids: string[] }
  | { type: "forge_reroll"; itemUid: string }
  | { type: "gacha_roll"; bannerId: string; count: 1 | 5 }
  | { type: "roll_enemy_drop"; enemyDefId: string; mapId?: MapId }
  | {
      type: "pickup_loot";
      defId: string;
      qty: number;
      itemUid?: string;
      enhanceLevel?: number;
      infusedElement?: InfusableElement;
      bonusStats?: StatBonus;
      isBossDrop?: boolean;
      sourceEnemyId?: string;
    }
  | { type: "shop_buy"; defId: string; qty: number; itemUid?: string }
  | { type: "shop_sell"; itemUid: string; qty?: number }
  | { type: "dismantle_item"; itemUid: string }
  | { type: "stash_deposit"; itemUid: string }
  | { type: "stash_withdraw"; itemUid: string }
  | { type: "stash_deposit_materials" }
  | { type: "use_consumable"; defId: string }
  | { type: "buy_backpack" }
  | { type: "unlock_waypoint"; waypointId: string; mapId?: MapId }
  | { type: "unlock_element"; element: CanonicalElement }
  | { type: "record_boss_kill"; bossId: string; isWorldBoss?: boolean; xpGain?: number; goldGain?: number }
  | { type: "reward_combat"; xpGain: number; goldGain: number; killsDelta?: number; reactionsDelta?: number };

/** Wire envelope for Dedicated WebSocket Room Server (`server/coopServer.ts`). */
export type WsClientToServerMsg =
  | { op: "create_room"; roomCode?: string; name: string }
  | { op: "join_room"; roomCode: string; name: string }
  | { op: "leave_room" }
  | { op: "relay"; targetId?: string; packet: NetGamePacket }
  | {
      op: "gateway_join";
      protocolVersion: number;
      accessToken?: string;
      isGuest?: boolean;
      guestName?: string;
      serverId: string;
      mapId: string;
    }
  | { op: "gateway_leave" }
  | { op: "gateway_select_map"; mapId: string }
  | { op: "gateway_presence"; mapId: string; player: PlayerNetSnapshot }
  | { op: "gateway_chat"; channel: GatewayChatChannel; text: string; recipientName?: string }
  | { op: "gateway_action"; requestId: string; action: AuthoritativeAction }
  | {
      op: "gateway_social";
      requestId: string;
      command: "friends" | "blocked" | "friend_add" | "friend_remove" | "block" | "unblock";
      username?: string;
    }
  | { op: "gateway_report"; requestId: string; username: string; reason: string };

export type WsServerToClientMsg =
  | { op: "room_ready"; roomCode: string; clientId: string; isHost: boolean; hostId: string; memberCount: number }
  | { op: "peer_joined"; clientId: string; name: string; memberCount: number }
  | { op: "peer_left"; clientId: string; newHostId: string; memberCount: number }
  | { op: "relay"; fromId: string; packet: NetGamePacket }
  | { op: "error"; message: string }
  | { op: "server_shutdown"; retryAfterMs: number }
  | {
      op: "gateway_ready";
      protocolVersion: number;
      server: GameServerSummary;
      mapId: string;
      instanceId: string;
      players: PlayerNetSnapshot[];
      messages: GatewayChatMessage[];
      character?: AuthoritativeCharacterSnapshot;
    }
  | {
      op: "gateway_map";
      mapId: string;
      instanceId: string;
      players: PlayerNetSnapshot[];
      messages: GatewayChatMessage[];
      character?: AuthoritativeCharacterSnapshot;
    }
  | { op: "gateway_presence"; action: "upsert"; mapId: string; instanceId: string; player: PlayerNetSnapshot }
  | { op: "gateway_presence"; action: "remove"; mapId: string; instanceId: string; playerId: string }
  | { op: "gateway_chat"; message: GatewayChatMessage }
  | {
      op: "gateway_action_result";
      requestId: string;
      ok: boolean;
      message?: string;
      character?: AuthoritativeCharacterSnapshot;
      gachaOutcomes?: Array<{
        bannerId: string;
        itemId: string;
        qty: number;
        rarity: Rarity;
        featured: boolean;
        isDuplicate: boolean;
        bonusShards: number;
        bonusGold: number;
        fakeOutFrom: Rarity | null;
        pityEpicAfter: number;
        pityLegendAfter: number;
      }>;
    }
  | {
      op: "gateway_social_result";
      requestId: string;
      ok: boolean;
      message: string;
      friends?: Array<{ userId: string; username: string; online?: boolean }>;
      blocked?: Array<{ userId: string; username: string }>;
    }
  | { op: "gateway_error"; message: string };
