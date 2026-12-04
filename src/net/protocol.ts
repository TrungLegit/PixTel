import type {
  ActiveBossLock,
  BiomeId,
  ClassId,
  ElementType,
  EquipSlot,
  InfusableElement,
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
  accountId?: string;
  mapId?: string;
  name: string;
  isHost: boolean;
  classId: ClassId;
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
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

export interface AuthoritativeLootItem {
  defId: string;
  qty: number;
  enhanceLevel?: number;
}

export interface AuthoritativeLootGrant {
  grantId: string;
  ownerId: string;
  enemyUid: number;
  defId: string;
  x: number;
  y: number;
  gold: number;
  xp: number;
  items: AuthoritativeLootItem[];
  expiresAt: number;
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
      authoritativeRewards?: Record<string, { gold: number; xp: number; items: AuthoritativeLootItem[] }>;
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

/** Wire envelope for Dedicated WebSocket Room Server (`server/coopServer.ts`). */
export type WsClientToServerMsg =
  | { op: "create_room"; roomCode?: string; name: string }
  | { op: "join_room"; roomCode: string; name: string }
  | { op: "rejoin_room"; roomCode: string; rejoinToken: string; name: string }
  | { op: "leave_room" }
  | { op: "ping"; clientSentAt: number }
  | { op: "relay"; targetId?: string; packet: NetGamePacket }
  | {
      op: "gateway_join";
      protocolVersion: number;
      accessToken: string;
      serverId: string;
      mapId: string;
      sessionLeaseId?: string;
      partyCode?: string;
    }
  | { op: "gateway_leave" }
  | { op: "gateway_select_map"; mapId: string; partyCode?: string }
  | { op: "gateway_presence"; mapId: string; player: PlayerNetSnapshot }
  | { op: "gateway_chat"; channel: GatewayChatChannel; text: string; recipientName?: string }
  | {
      op: "gateway_combat_intent";
      mapId: string;
      enemyUid: number;
      defId: string;
      campId: string;
      enemyX: number;
      enemyY: number;
      enemyMaxHp?: number;
      isBoss?: boolean;
      isWorldBoss?: boolean;
      attackKind: HeroAttackKind;
      skillMultiplier?: number;
      element?: ElementType;
    }
  | {
      op: "gateway_pickup_intent";
      mapId: string;
      grantId: string;
      playerX: number;
      playerY: number;
    };

export type WsServerToClientMsg =
  | {
      op: "room_ready";
      roomCode: string;
      clientId: string;
      isHost: boolean;
      hostId: string;
      memberCount: number;
      rejoinToken?: string;
    }
  | { op: "peer_joined"; clientId: string; name: string; memberCount: number }
  | { op: "peer_left"; clientId: string; newHostId: string; memberCount: number }
  | { op: "relay"; fromId: string; packet: NetGamePacket }
  | { op: "pong"; clientSentAt: number; serverTime: number }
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
      sessionLeaseId?: string;
      accountId?: string;
    }
  | {
      op: "session_kicked";
      message: string;
    }
  | {
      op: "gateway_map";
      mapId: string;
      instanceId: string;
      players: PlayerNetSnapshot[];
      messages: GatewayChatMessage[];
    }
  | { op: "gateway_presence"; action: "upsert"; mapId: string; instanceId: string; player: PlayerNetSnapshot }
  | { op: "gateway_presence"; action: "remove"; mapId: string; instanceId: string; playerId: string }
  | { op: "gateway_chat"; message: GatewayChatMessage }
  | { op: "gateway_correction"; mapId: string; x: number; y: number; reason: string }
  | {
      op: "gateway_combat_event";
      mapId: string;
      instanceId: string;
      attackerId: string;
      enemyUid: number;
      defId: string;
      damage: number;
      hp: number;
      maxHp: number;
      killed: boolean;
      x: number;
      y: number;
      grants?: AuthoritativeLootGrant[];
    }
  | {
      op: "gateway_loot_claimed";
      mapId: string;
      instanceId: string;
      grantId: string;
      ownerId: string;
      gold: number;
      xp: number;
      items: AuthoritativeLootItem[];
    }
  | { op: "gateway_error"; message: string };
