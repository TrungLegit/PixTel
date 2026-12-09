import type {
  ActiveBossLock,
  BiomeId,
  ClassId,
  ElementType,
  EquipSlot,
  InfusableElement,
  ItemInstance,
  LootSourceKind,
  MapId,
  RolledDrop,
  SaveDataV3,
} from "../data/types";
import type { HeroAnimState, HeroAttackKind } from "../graphics/paperDoll";
import type {
  TradeAuthoritativeSaveSync,
  TradeOfferItemInput,
  TradeSessionSnapshot,
} from "../systems/tradeRules";
import type {
  DifficultyId,
  DungeonId,
  DungeonRunStatus,
  ShisaSpawnRecord,
  TradingLobbyTierId,
} from "../systems/dungeonRooms";
import type { EnemyAnimKind, PlayerHitStyle } from "../world/entities";

export type FacingDir = "down" | "up" | "left" | "right";

export type CoopTransportMode = "webrtc" | "ws";

export type CoopPingKind = "gather" | "attack" | "defend" | "help" | "loot" | "puzzle";
export type CoopEmoteId = "gg" | "wave" | "laugh" | "love" | "cheer" | "help" | "loot" | "puzzle";
export type CoopActivityKind =
  | "elemental_pads"
  | "logic_circuit"
  | "pattern_puzzle"
  | "obby_gauntlet"
  | "hold_base"
  | "capture_flag";

export const MAX_COOP_PLAYERS = 4;
export const WS_PROTOCOL_VERSION = 3;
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
  name: string;
  isHost: boolean;
  classId: ClassId;
  gender?: "male" | "female";
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  facing: 1 | -1;
  facingDir: FacingDir;
  aimAngle: number;
  downed?: boolean;
  mapId?: MapId;
  inCombat?: boolean;
  bossActive?: boolean;
  guildTag?: string;
  title?: string;
  aura?: string;
  avatarId?: import("../data/achievements").ProfileAvatarId;
  tagname?: string;
  aboutMe?: string;
  bannerId?: import("../data/achievements").ProfileBannerId;
  nameplateFx?: import("../data/achievements").NameplateFxId;
  trailFx?: import("../data/achievements").TrailFxId;
  finisherFx?: import("../data/achievements").FinisherFxId;
  pinnedAchievements?: string[];
  honorPoints?: number;
  animState: HeroAnimState;
  attackKind: HeroAttackKind;
  attackProgress: number;
  comboStep?: 1 | 2 | 3;
  skillRecast?: boolean;
  sprinting?: boolean;
  strafeDir?: -1 | 0 | 1;
  turnFlash?: boolean;
  huntActive?: boolean;
  attackElement?: ElementType | null;
  shieldGuard: boolean;
  aegisActive: boolean;
  buffActive: boolean;
  chargePct: number;
  walkTime: number;
  atk?: number;
  elementBonus?: number;
  weaponTier?: number;
  droneActive?: boolean;
  cloneActive?: boolean;
  turrets?: TurretNetSnapshot[];
  equip: Record<EquipSlot, CompactEquipSlot | null>;
}

export interface TurretNetSnapshot {
  uid: number;
  x: number;
  y: number;
  age: number;
  maxLife: number;
  kind?: "turret" | "prism_turret";
}

export interface EnemyProjectileNetSnapshot {
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  preset: string;
  element?: ElementType;
  spawnHazardOnHit?: "moss_pool" | "volt_snare";
  hazardDamage?: number;
}

export interface HazardNetSnapshot {
  uid: number;
  owner: "player" | "enemy";
  kind:
    | "vortex"
    | "meteor"
    | "afterimage"
    | "acid_pool"
    | "moss_pool"
    | "null_frost"
    | "chroma_bloom"
    | "flame_trail"
    | "bleach_zone"
    | "skyfall_crystal"
    | "boss_cone"
    | "boss_slam"
    | "boss_thorns"
    | "boss_erase"
    | "boss_cross"
    | "boss_rot_cross"
    | "tempest_sigil"
    | "quantum_mine"
    | "pollen_vortex"
    | "volt_snare"
    | "parallel_beam"
    | "chrono_ring"
    | "stasis_implosion"
    | "prism_fortress"
    | "gravity_well"
    | "chroma_sanctuary";
  x: number;
  y: number;
  radius: number;
  delay: number;
  age: number;
  maxLife: number;
  tickTimer: number;
  damage: number;
  angle?: number;
  element?: ElementType;
  vfxPreset?: string;
  liveVfx?: { modId: string; mode?: string; offsetY?: number; startTime?: number };
  knockback?: number;
  triggered: boolean;
}

export interface EnemyNetSnapshot {
  uid: number;
  defId: string;
  campId: string;
  biome: BiomeId;
  x: number;
  y: number;
  homeX?: number;
  homeY?: number;
  hp: number;
  maxHp: number;
  atk?: number;
  def?: number;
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
  weakPointActive?: boolean;
  weakPointAngle?: number;
}

export interface TotemNetSnapshot {
  uid: number;
  element: InfusableElement;
  x: number;
  y: number;
  lit: boolean;
}

export interface SharedCoopParcelSnapshot {
  parcelId: string;
  senderId: string;
  senderName: string;
  mapId: MapId;
  x: number;
  y: number;
  item: ItemInstance;
  createdAt: number;
}

export interface CoopActivityPadNode {
  id: number;
  x: number;
  y: number;
  radius: number;
  element: InfusableElement;
  active: boolean;
  occupantName?: string;
  glyph?: number;
}

export interface CoopActivityHazardBar {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  phaseOffset: number;
  period: number;
  suppressed: boolean;
}

export interface CoopActivityStateSnapshot {
  activityId: string;
  kind: CoopActivityKind;
  mapId: MapId;
  originX: number;
  originY: number;
  partySize: number;
  requiredPlayers: number;
  status: "active" | "completed" | "failed";
  title: string;
  objectiveText: string;
  progress: number;
  targetProgress: number;
  timeLeft: number;
  maxTime: number;
  wave?: number;
  maxWaves?: number;
  baseHp?: number;
  baseMaxHp?: number;
  flagX?: number;
  flagY?: number;
  flagCarrierId?: string | null;
  flagCarrierName?: string | null;
  goalX?: number;
  goalY?: number;
  nodes: CoopActivityPadNode[];
  targetPattern?: number[];
  lasers?: CoopActivityHazardBar[];
  checkpointsReached?: string[];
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
      mapId?: MapId;
      waypoints: string[];
      openedChests: string[];
      players: PlayerNetSnapshot[];
      enemies: EnemyNetSnapshot[];
      totems: TotemNetSnapshot[];
      bossLock: ActiveBossLock | null;
    }
  | {
      type: "player_state";
      mapId?: MapId;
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
      type: "revive_denied";
      reviverId: string;
      remainingSec: number;
    }
  | {
      type: "party_roster";
      players: PlayerNetSnapshot[];
    }
  | {
      type: "world_state";
      mapId?: MapId;
      enemies: EnemyNetSnapshot[];
      totems: TotemNetSnapshot[];
      enemyProjectiles?: EnemyProjectileNetSnapshot[];
      hazards?: HazardNetSnapshot[];
      bossLock: ActiveBossLock | null;
    }
  | {
      type: "damage_ack";
      enemyUid: number;
      dmg: number;
      crit: boolean;
      element?: ElementType;
      x: number;
      y: number;
    }
  | {
      type: "enemy_direct_strike";
      targetId: string;
      enemyUid: number;
      damage: number;
      kind: "cone" | "line" | "counter";
      x: number;
      y: number;
      angle: number;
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
      armorPenPct?: number;
      poiseBreakPct?: number;
      hitWeakPoint?: boolean;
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
      pingKind?: CoopPingKind;
      color?: string;
    }
  | {
      type: "emote";
      playerId: string;
      name: string;
      emoteId: CoopEmoteId;
      x: number;
      y: number;
    }
  | {
      type: "voice_signal";
      fromId: string;
      targetId: string;
      signal: {
        kind: "offer" | "answer" | "ice";
        sdp?: { type: "offer" | "answer"; sdp?: string };
        candidate?: {
          candidate?: string;
          sdpMid?: string | null;
          sdpMLineIndex?: number | null;
          usernameFragment?: string | null;
        };
      };
    }
  | {
      type: "voice_state";
      playerId: string;
      joined: boolean;
      muted: boolean;
      deafened: boolean;
      speaking: boolean;
    }
  | {
      type: "coop_share_drop";
      parcel: SharedCoopParcelSnapshot;
    }
  | {
      type: "coop_share_claim_req";
      parcelId: string;
      claimerId: string;
      claimerName: string;
    }
  | {
      type: "coop_share_award";
      parcelId: string;
      winnerId: string;
      winnerName: string;
      senderName: string;
      item: ItemInstance;
    }
  | {
      type: "coop_share_sync";
      parcels: SharedCoopParcelSnapshot[];
      lastClaimNotice?: {
        parcelId: string;
        winnerName: string;
        senderName: string;
        itemName: string;
      };
    }
  | {
      type: "coop_activity_state";
      state: CoopActivityStateSnapshot | null;
    }
  | {
      type: "coop_activity_action";
      playerId: string;
      playerName: string;
      action:
        | { kind: "start"; activityKind: CoopActivityKind }
        | { kind: "cancel" }
        | { kind: "interact_node"; nodeId: number }
        | { kind: "pass_flag"; x: number; y: number }
        | { kind: "obby_hit"; resetX: number; resetY: number };
    }
  | {
      type: "coop_activity_reward";
      activityId: string;
      activityKind: CoopActivityKind;
      title: string;
      partySize: number;
      gold: number;
      xp: number;
      bonusItemDefIds: string[];
    }
  | {
      type: "chat_message";
      channel: "party";
      senderName: string;
      text: string;
      sentAt: number;
    }
  | {
      type: "dungeon_config";
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      partyMemberIds?: string[];
      partyLevels?: Record<string, number>;
      highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null;
    }
  | {
      type: "dungeon_start";
      instanceId: string;
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      seed: number;
      totalRooms: number;
      state: DungeonNetRunState;
    }
  | {
      type: "dungeon_state";
      state: DungeonNetRunState;
      highestUnlockedByMember?: Record<string, { dungeonId: DungeonId; difficulty: DifficultyId }>;
    }
  | {
      type: "dungeon_shisa_spawn";
      instanceId: string;
      roomIndex: number;
      shisa: ShisaSpawnRecord;
    }
  | {
      type: "dungeon_clear";
      instanceId: string;
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      state: DungeonNetRunState;
      rewardsByPlayer: Record<
        string,
        {
          exp: number;
          gold: number;
          loot?: ItemInstance | null;
          friendCount: number;
          friendBonusPct: number;
        }
      >;
      shisaBonusClaimed?: boolean;
    }
  | {
      type: "trading_lobby_tier";
      playerId: string;
      tierId: TradingLobbyTierId;
      minLevel: number;
      instanceId?: string;
      ok?: boolean;
      reason?: string;
    }
  | {
      type: "friend_sync";
      playerId: string;
      friendIds: string[];
    }
  | {
      type: "dungeon_error";
      targetPlayerId?: string;
      code?: "LEVEL_TOO_LOW" | "INVALID_DUNGEON" | "NOT_HOST" | "HARDCORE_FAILED";
      reason: string;
      requiredLevel?: number;
      highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null;
    }
  | {
      type: "honor_burst";
      playerId: string;
      fxId: import("../data/achievements").FinisherFxId;
      label?: string;
      x: number;
      y: number;
    }
  | {
      type: "party_support";
      senderId: string;
      kind: "shield" | "fortress" | "heal" | "elem_boost";
      x: number;
      y: number;
      radius: number;
      amount: number;
      duration: number;
    }
  | {
      type: "peer_left";
      playerId: string;
    };

export interface DungeonNetRunState {
  runId: string;
  dungeonId: DungeonId;
  difficulty: DifficultyId;
  hardcore: boolean;
  seed: number;
  privateInstanceId: string | null;
  currentRoomIndex: number;
  totalRooms: number;
  teamLivesRemaining: number;
  initialTeamLives: number;
  status: DungeonRunStatus;
  shisaSpawnedThisRun: boolean;
  shisaSpawn: ShisaSpawnRecord | null;
  partyMemberIds: string[];
  roomsState?: {
    roomIndex: number;
    unlocked: boolean;
    cleared: boolean;
    portalUnlocked: boolean;
  }[];
}

export interface PublicCoopRoomSummary {
  roomCode: string;
  hostName: string;
  memberCount: number;
  maxMembers: number;
  mapId?: MapId;
  dungeonName?: string;
  createdAt: number;
}

/** Wire envelope for Dedicated WebSocket Room Server (`server/coopServer.ts`). */
export type WsClientToServerMsg =
  | { op: "create_room"; roomCode?: string; name: string; rejoinToken?: string; isPublic?: boolean }
  | { op: "join_room"; roomCode: string; name: string; rejoinToken?: string }
  | { op: "leave_room" }
  | { op: "list_rooms" }
  | { op: "relay"; targetId?: string; packet: NetGamePacket }
  | {
      op: "gateway_join";
      protocolVersion: number;
      accessToken: string;
      serverId: string;
      mapId: string;
      sessionLeaseId?: string;
    }
  | { op: "gateway_leave" }
  | { op: "gateway_select_map"; mapId: string }
  | { op: "gateway_presence"; mapId: string; player: PlayerNetSnapshot }
  | { op: "gateway_chat"; channel: GatewayChatChannel; text: string; recipientName?: string }
  | {
      op: "loot_roll_request";
      requestId: string;
      idempotencyKey: string;
      mapId: MapId;
      sourceKind: LootSourceKind;
      sourceId: string;
      playerLevel: number;
      luck?: number;
      classId?: ClassId;
      alreadyCleared?: boolean;
      restoredBiome?: boolean;
      scope?: "self" | "instance_party";
      x?: number;
      y?: number;
    }
  | {
      op: "trade_invite";
      requestId: string;
      idempotencyKey?: string;
      partnerUserId?: string;
      targetUserId?: string;
      partnerUsername?: string;
      inCombat?: boolean;
      bossActive?: boolean;
    }
  | {
      op: "trade_respond";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      accept: boolean;
    }
  | {
      op: "trade_set_offer";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      items: TradeOfferItemInput[];
      gold: number;
      expectedRevision?: number;
    }
  | {
      op: "trade_lock";
      requestId: string;
      idempotencyKey: string;
      tradeId: string;
      expectedRevision: number;
      locked?: boolean;
    }
  | {
      op: "trade_confirm";
      requestId: string;
      idempotencyKey: string;
      tradeId: string;
      expectedRevision: number;
    }
  | {
      op: "trade_cancel";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      reason?: string;
    }
  | {
      op: "dungeon_config";
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      playerLevel?: number;
    }
  | {
      op: "dungeon_start";
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      playerLevel?: number;
      seed?: number;
    }
  | {
      op: "dungeon_member_death";
      instanceId: string;
    }
  | {
      op: "trading_lobby_enter";
      tierId: TradingLobbyTierId;
      playerLevel: number;
    }
  | {
      op: "friend_sync";
      friendIds: string[];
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
      resumed?: boolean;
      isPublic?: boolean;
      memberIds?: string[];
    }
  | { op: "rooms_list"; rooms: PublicCoopRoomSummary[] }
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
  | { op: "gateway_mail_notify"; notification: import("./mailboxTypes").MailboxNotificationPayload }
  | { op: "gateway_kicked"; reason: string }
  | { op: "session_kicked"; message: string }
  | { op: "gateway_error"; message: string }
  | {
      op: "loot_awarded";
      requestId: string;
      rollId: string;
      recipientUserId: string;
      mapId: MapId;
      sourceKind: LootSourceKind;
      sourceId: string;
      drops: RolledDrop[];
      goldBonus: number;
      pityCounters: Record<string, number>;
      totalRolls: number;
      updatedAt: string;
      serverAuthoritative: true;
      x?: number;
      y?: number;
    }
  | {
      op: "trade_invite";
      requestId?: string;
      session: TradeSessionSnapshot;
    }
  | {
      op: "trade_state";
      requestId?: string;
      session: TradeSessionSnapshot;
    }
  | {
      op: "trade_completed";
      requestId?: string;
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_settled";
      requestId?: string;
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_cancelled";
      requestId?: string;
      session: TradeSessionSnapshot;
      reason?: string;
      saveSync?: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_closed";
      tradeId: string;
      status: "completed" | "settled" | "cancelled" | "expired" | "failed";
      reason?: string;
    }
  | {
      op: "trade_save_sync";
      requestId?: string;
      saveSync: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_error";
      requestId?: string;
      status?: number;
      code?: string;
      message: string;
    }
  | {
      op: "save_sync";
      save: SaveDataV3;
      version: number;
      updatedAt: string;
      reason: "trade" | "guild_create" | "guild_vault" | string;
      tradeId?: string;
      guildId?: string;
    }
  | {
      op: "guild_event";
      event: {
        type: string;
        guildId: string;
        guildName?: string;
        guildTag?: string;
        actorId: string | null;
        summary: string;
        at: string;
        data?: Record<string, unknown>;
      };
    }
  | {
      op: "dungeon_config_sync";
      roomCode: string;
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null;
    }
  | {
      op: "dungeon_start_ack";
      ok: boolean;
      instanceId?: string;
      dungeonId: DungeonId;
      difficulty: DifficultyId;
      hardcore: boolean;
      reason?: string;
      highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null;
    }
  | {
      op: "dungeon_error";
      code: "LEVEL_TOO_LOW" | "INVALID_DUNGEON" | "NOT_HOST" | "HARDCORE_FAILED";
      reason: string;
      requiredLevel?: number;
      highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null;
    }
  | {
      op: "trading_lobby_ack";
      ok: boolean;
      tierId: TradingLobbyTierId;
      minLevel: number;
      instanceId?: string;
      reason?: string;
    }
  | {
      op: "friend_sync_ack";
      friendIds: string[];
    };
