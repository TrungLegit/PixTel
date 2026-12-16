import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type Peer from "peerjs";
import type { DataConnection } from "peerjs";
import { EQUIP_SLOTS, type EquipSlot } from "../data/types";
import {
  MAX_COOP_PLAYERS,
  generateRoomCode,
  normalizeRoomCode,
  type CompactEquipSlot,
  type CoopTransportMode,
  type NetGamePacket,
  type PlayerNetSnapshot,
  type PublicCoopRoomSummary,
  type WsClientToServerMsg,
  type WsServerToClientMsg,
} from "./protocol";
import { getCoopWsUrl, getQueryWsOverride, isHttpsPublicPage, isLoopbackEndpointUrl } from "../config/api";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { sfx, type SpatialSfxKind } from "../audio/chiptuneSynth";

export type CoopConnectionStatus = "offline" | "connecting" | "connected" | "error";

export interface CoopClientCallbacks {
  onStatusChange: (status: CoopConnectionStatus, detail?: string) => void;
  onPacket: (fromId: string, packet: NetGamePacket) => void;
  onPeerJoined: (peerId: string) => void;
  onPeerLeft: (peerId: string) => void;
  onRoomSwitched?: (prevCode: string, nextCode: string) => void;
  onWsServerMessage?: (msg: WsServerToClientMsg) => void;
}

export type CoopCallbacks = CoopClientCallbacks;

export interface CoopClientOptions {
  supabaseClientFactory?: () => SupabaseClient | null;
  disableCloudRelay?: boolean;
  disablePeerJs?: boolean;
}

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;
const SUPABASE_URL = rawEnv?.VITE_SUPABASE_URL?.trim() ?? "";
const SUPABASE_ANON_KEY =
  rawEnv?.VITE_SUPABASE_ANON_KEY?.trim() || rawEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || "";

const PEER_ROOM_PREFIX = "pixtel-coop-v27-";

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

const ROOM_WIDE_PACKET_TYPES = new Set<NetGamePacket["type"]>([
  "hello",
  "player_state",
  "revive_denied",
  "ping_beacon",
  "emote",
  "voice_state",
  "hero_fx",
  "chat_message",
  "waypoint_unlocked",
  "dungeon_config",
  "dungeon_start",
  "dungeon_state",
  "dungeon_shisa_spawn",
  "dungeon_clear",
  "trading_lobby_tier",
  "friend_sync",
  "dungeon_error",
  "coop_activity_state",
  "coop_share_sync",
  "honor_burst",
  "party_support",
]);

const HIGH_FREQ_RELAY_TYPES = new Set<NetGamePacket["type"]>(["player_state", "world_state"]);
const CLOUD_RELAY_MIN_INTERVAL_MS = 95;
const COOP_IDLE_HEARTBEAT_MS = 2_000;

function roundHalf(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 2) / 2 : 0;
}

function roundTenth(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
}

function roundTwentieth(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 20) / 20 : 0;
}

function detachEventEmitter(target: unknown): void {
  if (!target || typeof target !== "object") return;
  const emitter = target as { removeAllListeners?: () => void };
  if (typeof emitter.removeAllListeners === "function") {
    try {
      emitter.removeAllListeners();
    } catch {
      // ignore teardown listener cleanup errors
    }
  }
}

function detachWebSocketHandlers(sock: WebSocketLike | null | undefined): void {
  if (!sock) return;
  sock.onopen = null;
  sock.onmessage = null;
  sock.onerror = null;
  sock.onclose = null;
}

export function isIdleDirtyCheckEligible(player: PlayerNetSnapshot): boolean {
  return (
    !player.downed &&
    player.animState === "idle" &&
    !player.inCombat &&
    !player.bossActive &&
    !player.skillRecast &&
    !player.shieldGuard &&
    !player.aegisActive &&
    !player.buffActive &&
    !player.turnFlash &&
    !player.huntActive &&
    !player.sprinting &&
    !player.strafeDir &&
    !player.droneActive &&
    !player.cloneActive &&
    (player.chargePct ?? 0) <= 0 &&
    (!player.turrets || player.turrets.length === 0)
  );
}

export function compactPlayerSnapshot(player: PlayerNetSnapshot): PlayerNetSnapshot {
  const equip = {} as Record<EquipSlot, CompactEquipSlot | null>;
  const rawEquip = (player.equip ?? {}) as Record<string, CompactEquipSlot | null | undefined>;
  for (const slot of EQUIP_SLOTS) {
    const entry = rawEquip[slot];
    equip[slot] = entry
      ? {
          defId: entry.defId,
          enh: entry.enh,
          ...(entry.inf !== undefined ? { inf: entry.inf } : {}),
        }
      : null;
  }
  const turrets =
    Array.isArray(player.turrets) && player.turrets.length > 0
      ? player.turrets.map((t) => ({
          uid: t.uid,
          x: roundHalf(t.x),
          y: roundHalf(t.y),
          age: roundTenth(t.age),
          maxLife: t.maxLife,
        }))
      : undefined;
  return {
    ...player,
    hp: Number.isFinite(player.hp) ? Math.round(player.hp) : 0,
    x: roundHalf(player.x),
    y: roundHalf(player.y),
    aimAngle: roundTenth(player.aimAngle),
    attackProgress: roundTwentieth(player.attackProgress),
    chargePct: roundTwentieth(player.chargePct),
    walkTime: roundTenth(player.walkTime),
    ...(Array.isArray(player.pinnedAchievements)
      ? { pinnedAchievements: [...player.pinnedAchievements] }
      : {}),
    ...(turrets ? { turrets } : {}),
    equip,
  };
}

export function matchesCompactIdlePlayer(
  raw: PlayerNetSnapshot,
  prev: PlayerNetSnapshot
): boolean {
  if (
    raw.id !== prev.id ||
    raw.accountId !== prev.accountId ||
    raw.name !== prev.name ||
    raw.isHost !== prev.isHost ||
    raw.classId !== prev.classId ||
    raw.gender !== prev.gender ||
    raw.level !== prev.level ||
    Math.round(raw.hp) !== prev.hp ||
    raw.maxHp !== prev.maxHp ||
    roundHalf(raw.x) !== prev.x ||
    roundHalf(raw.y) !== prev.y ||
    raw.facing !== prev.facing ||
    raw.facingDir !== prev.facingDir ||
    roundTenth(raw.aimAngle) !== prev.aimAngle ||
    Boolean(raw.downed) !== Boolean(prev.downed) ||
    raw.mapId !== prev.mapId ||
    raw.guildTag !== prev.guildTag ||
    raw.title !== prev.title ||
    raw.aura !== prev.aura ||
    raw.avatarId !== prev.avatarId ||
    raw.tagname !== prev.tagname ||
    raw.aboutMe !== prev.aboutMe ||
    raw.bannerId !== prev.bannerId ||
    raw.nameplateFx !== prev.nameplateFx ||
    raw.trailFx !== prev.trailFx ||
    raw.finisherFx !== prev.finisherFx ||
    raw.honorPoints !== prev.honorPoints ||
    raw.animState !== prev.animState ||
    raw.attackKind !== prev.attackKind ||
    roundTwentieth(raw.attackProgress) !== prev.attackProgress ||
    raw.comboStep !== prev.comboStep ||
    raw.attackElement !== prev.attackElement ||
    roundTwentieth(raw.chargePct) !== prev.chargePct ||
    roundTenth(raw.walkTime) !== prev.walkTime ||
    raw.atk !== prev.atk ||
    raw.elementBonus !== prev.elementBonus ||
    raw.weaponTier !== prev.weaponTier
  ) {
    return false;
  }

  const rawPins = raw.pinnedAchievements;
  const prevPins = prev.pinnedAchievements;
  const rawLen = rawPins?.length ?? 0;
  const prevLen = prevPins?.length ?? 0;
  if (rawLen !== prevLen) return false;
  for (let i = 0; i < rawLen; i++) {
    if (rawPins![i] !== prevPins![i]) return false;
  }

  const rawEquip = (raw.equip ?? {}) as Record<string, CompactEquipSlot | null | undefined>;
  const prevEquip = (prev.equip ?? {}) as Record<string, CompactEquipSlot | null | undefined>;
  for (const slot of EQUIP_SLOTS) {
    const a = rawEquip[slot] ?? null;
    const b = prevEquip[slot] ?? null;
    if (a === b) continue;
    if (!a || !b || a.defId !== b.defId || a.enh !== b.enh || a.inf !== b.inf) {
      return false;
    }
  }
  return true;
}

type PeerConstructor = typeof Peer;
let cachedPeerConstructor: PeerConstructor | null = null;
let peerConstructorPromise: Promise<PeerConstructor> | null = null;

async function loadPeerConstructor(): Promise<PeerConstructor> {
  if (cachedPeerConstructor) return cachedPeerConstructor;
  if (!peerConstructorPromise) {
    peerConstructorPromise = import("peerjs")
      .then((mod) => {
        const modRec = mod as unknown as {
          default?: PeerConstructor | { default?: PeerConstructor; Peer?: PeerConstructor };
          Peer?: PeerConstructor;
        };
        const ctor =
          (typeof modRec.default === "function" ? modRec.default : undefined) ??
          (typeof modRec.Peer === "function" ? modRec.Peer : undefined) ??
          (typeof modRec.default === "object" && modRec.default
            ? (modRec.default.default ?? modRec.default.Peer)
            : undefined);
        if (typeof ctor !== "function") {
          throw new Error("PeerJS constructor unavailable");
        }
        cachedPeerConstructor = ctor;
        return ctor;
      })
      .catch((err) => {
        peerConstructorPromise = null;
        throw err;
      });
  }
  return peerConstructorPromise;
}

type CloudCtrlMessage =
  | { op: "join_req"; fromId: string; name: string }
  | { op: "join_ack"; targetId: string; hostId: string; roomCode: string; peerAvailable: boolean }
  | { op: "join_reject"; targetId: string; reason: string }
  | { op: "cloud_ready"; fromId: string; name: string }
  | { op: "guest_leave"; fromId: string }
  | { op: "room_closed"; hostId: string };

interface CloudPacketEnvelope {
  fromId: string;
  targetId?: string;
  excludeId?: string;
  packet: NetGamePacket;
}

/**
 * Dual-Transport Co-op Network Manager:
 * 1. `webrtc` (Default Online mode): Hybrid PeerJS WebRTC P2P + automatic Supabase Realtime Cloud Relay fallback (works across 4G/symmetric NAT/firewalls).
 * 2. `ws` (Dedicated Node Server `server/coopServer.ts`): Low-latency WebSocket Room Relay (`ws://` or `wss://`).
 * Includes automatic 2D Spatial Audio attenuation & stereo panning for incoming teammate packets!
 */
export class CoopClient {
  mode: CoopTransportMode = "webrtc";
  status: CoopConnectionStatus = "offline";
  statusDetail = "";
  roomCode = "";
  localId = `p_${Math.random().toString(36).slice(2, 9)}`;
  playerName = DEFAULT_HERO_NAME;
  isHost = false;
  hostId = "";
  publicRoom = false;

  private _customWsServerUrl: string | undefined = undefined;
  private cb: CoopClientCallbacks;
  private wsFactory: WebSocketFactory;
  private options?: CoopClientOptions;
  private listenerPosProvider: (() => { x: number; y: number } | null) | null = null;
  private peerStepState = new Map<string, { walkStep: number; animState: string }>();

  // WebRTC PeerJS state
  private peer: Peer | null = null;
  private peerOpenReady = false;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();

  // Supabase Realtime Cloud Relay state
  private supabaseClient: SupabaseClient | null = null;
  private cloudChannel: RealtimeChannel | null = null;
  private cloudGuestIds = new Set<string>();
  private announcedPeers = new Set<string>();
  private guestCloudRelayActive = false;
  private cloudLastSentAt = new Map<string, number>();
  private cloudPendingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private cloudPendingPayloads = new Map<string, CloudPacketEnvelope>();
  private transientTimers = new Set<ReturnType<typeof setTimeout>>();
  private sessionEpoch = 0;

  // Outgoing player_state rounding & idle dirty-check state
  private lastSentPlayerState: PlayerNetSnapshot | null = null;
  private lastSentPlayerMapId: string | undefined = undefined;
  private lastSentPlayerAt = 0;

  // WebSocket state
  private ws: WebSocketLike | null = null;
  private wsIntent: {
    op: "create_room" | "join_room";
    code: string;
    rejoinToken?: string;
    isPublic?: boolean;
  } | null = null;
  private wsRejoinToken = "";
  private wsIsPublic = false;
  private knownWsMemberIds = new Set<string>();
  private publicRoomWaiters = new Set<{
    resolve: (rooms: PublicCoopRoomSummary[]) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();
  private wsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private wsRetryAttempt = 0;
  private wsRetryAfterMs = 0;
  private wsInitialSettled = false;
  private wsInitialResolve: ((code: string) => void) | null = null;
  private wsInitialReject: ((error: Error) => void) | null = null;

  constructor(cb: CoopClientCallbacks, customWsFactory?: WebSocketFactory, options?: CoopClientOptions) {
    this.cb = cb;
    this.options = options;
    this.wsFactory =
      customWsFactory ??
      ((url: string) => new WebSocket(url) as unknown as WebSocketLike);
    if (getQueryWsOverride()) {
      this.mode = "ws";
    }
  }

  get callbacks(): CoopClientCallbacks {
    return this.cb;
  }

  get wsServerUrl(): string {
    return this._customWsServerUrl !== undefined ? this._customWsServerUrl : getCoopWsUrl();
  }

  set wsServerUrl(url: string) {
    this._customWsServerUrl = url;
  }

  private _trackTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      this.transientTimers.delete(timer);
      fn();
    }, ms);
    this.transientTimers.add(timer);
    return timer;
  }

  private _clearTrackedTimeout(timer: ReturnType<typeof setTimeout> | null | undefined) {
    if (timer === null || timer === undefined) return;
    clearTimeout(timer);
    this.transientTimers.delete(timer);
  }

  private _resetOutgoingPlayerCache() {
    this.lastSentPlayerState = null;
    this.lastSentPlayerMapId = undefined;
    this.lastSentPlayerAt = 0;
  }

  /** Registers local player world coordinates so incoming Co-op packets play distance-attenuated spatial SFX. */
  setListenerPositionProvider(provider: (() => { x: number; y: number } | null) | null) {
    this.listenerPosProvider = provider;
  }

  /** Updates status directly to an inline validation/connection error when disconnected. */
  setErrorStatus(detail: string) {
    this._setStatus("error", detail);
  }

  /** Clears stale error status back to offline without disconnecting an active session. */
  clearErrorStatus() {
    if (this.status === "error") {
      this._setStatus("offline", "");
    }
  }

  private _getSupabaseClient(): SupabaseClient | null {
    if (this.options?.disableCloudRelay) return null;
    if (this.options?.supabaseClientFactory) {
      this.supabaseClient ??= this.options.supabaseClientFactory();
      return this.supabaseClient;
    }
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
    if (!this.supabaseClient) {
      this.supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
    }
    return this.supabaseClient;
  }

  private _notifyPeerJoinedOnce(peerId: string) {
    if (!peerId || peerId === this.localId || this.announcedPeers.has(peerId)) return;
    this.announcedPeers.add(peerId);
    this._resetOutgoingPlayerCache();
    this.cb.onPeerJoined(peerId);
  }

  private _updateOnlineMemberStatusDetail() {
    if (!this.isHost || this.mode !== "webrtc" || this.status !== "connected") return;
    const count = 1 + this.guestConns.size + this.cloudGuestIds.size;
    this._setStatus("connected", `Phòng [${this.roomCode}] (${count}/${MAX_COOP_PLAYERS} người)`);
  }

  private _emitPeerPacket(fromId: string, pkt: NetGamePacket) {
    const listener = this.listenerPosProvider?.();
    if (listener) {
      if (pkt.type === "hero_fx" && pkt.playerId !== this.localId) {
        const inferredKind: SpatialSfxKind =
          pkt.sfxKind ??
          (pkt.preset.includes("legendary")
            ? "ult"
            : pkt.preset.includes("crit")
              ? "charge"
              : pkt.preset.includes("zap")
                ? "skill"
                : pkt.preset.includes("poof")
                  ? "dash"
                  : "slash");
        sfx.playSpatialSfx(inferredKind, listener.x, listener.y, pkt.x, pkt.y, {
          classId: pkt.classId,
          element: pkt.element,
        });
      } else if ((pkt.type === "ping_beacon" || pkt.type === "emote") && pkt.playerId !== this.localId) {
        sfx.playSpatialSfx("ping", listener.x, listener.y, pkt.x, pkt.y, { maxDist: 900 });
      } else if (pkt.type === "waypoint_unlocked") {
        sfx.playSpatialSfx("waypoint", listener.x, listener.y, pkt.wx, pkt.wy, { maxDist: 720 });
      } else if (pkt.type === "reaction_vfx" && !this.isHost) {
        sfx.playSpatialSfx("reaction", listener.x, listener.y, pkt.x, pkt.y);
      } else if (pkt.type === "enemy_killed" && !this.isHost) {
        sfx.playSpatialSfx(
          pkt.isBoss ? "boss_roar" : "explosion",
          listener.x,
          listener.y,
          pkt.x,
          pkt.y,
          { bossDefId: pkt.defId }
        );
      } else if (pkt.type === "player_state" && pkt.player.id !== this.localId) {
        const rp = pkt.player;
        const prev = this.peerStepState.get(rp.id);
        const curStep = Math.floor(rp.walkTime * 0.75);
        if (rp.animState === "dash" && prev?.animState !== "dash") {
          sfx.playSpatialSfx("dash", listener.x, listener.y, rp.x, rp.y, { classId: rp.classId });
        } else if (rp.animState === "run" && prev && curStep !== prev.walkStep) {
          sfx.playSpatialSfx("footstep", listener.x, listener.y, rp.x, rp.y, { maxDist: 280 });
        }
        this.peerStepState.set(rp.id, { walkStep: curStep, animState: rp.animState });
      } else if (pkt.type === "peer_left") {
        this.peerStepState.delete(pkt.playerId);
      }
    }
    if (pkt.type === "revive_player" && pkt.targetId === this.localId) {
      this._resetOutgoingPlayerCache();
    }
    this.cb.onPacket(fromId, pkt);
  }

  get isConnected(): boolean {
    return this.status === "connected";
  }

  private _setStatus(st: CoopConnectionStatus, detail = "") {
    this.status = st;
    this.statusDetail = detail;
    this.cb.onStatusChange(st, detail);
  }

  /** Creates a new Co-op Room (1-4 players) as Room Host and resolves with the 6-char Room Code. */
  async hostRoom(opts?: {
    mode?: CoopTransportMode;
    roomCode?: string;
    playerName?: string;
    wsUrl?: string;
    isPublic?: boolean;
  }): Promise<string> {
    const desiredPublic = opts?.isPublic ?? this.publicRoom;
    this.disconnect();
    this.publicRoom = desiredPublic;
    this.mode = opts?.mode ?? this.mode;
    this.playerName = sanitizePlayerName(opts?.playerName ?? this.playerName, DEFAULT_HERO_NAME);
    if (opts?.wsUrl) this.wsServerUrl = opts.wsUrl.trim();

    const hasCustomCode = Boolean(opts?.roomCode && normalizeRoomCode(opts.roomCode).length >= 4);
    const desiredCode = normalizeRoomCode(opts?.roomCode || generateRoomCode(6));
    this.roomCode = desiredCode;
    this.isHost = true;
    this._setStatus("connecting", `Đang tạo phòng ${desiredCode}...`);

    if (this.mode === "ws") {
      return this._connectWs("create_room", desiredCode, desiredPublic);
    }
    return this._hostOnline(desiredCode, hasCustomCode);
  }

  /** Joins an existing Co-op Room using its 6-char Room Code as a Guest. */
  async joinRoom(
    rawCode: string,
    opts?: {
      mode?: CoopTransportMode;
      playerName?: string;
      wsUrl?: string;
    }
  ): Promise<string> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      this._setStatus("error", "Mã phòng cần từ 4–8 ký tự!");
      throw new Error("Invalid room code");
    }
    this.disconnect();
    this.mode = opts?.mode ?? this.mode;
    this.playerName = sanitizePlayerName(opts?.playerName ?? this.playerName, DEFAULT_HERO_NAME);
    if (opts?.wsUrl) this.wsServerUrl = opts.wsUrl.trim();

    this.roomCode = code;
    this.isHost = false;
    this._setStatus("connecting", `Đang vào phòng ${code}...`);

    if (this.mode === "ws") {
      return this._connectWs("join_room", code, false);
    }
    return this._joinOnline(code);
  }

  /** Fetches currently open Public Co-op rooms from the Dedicated WebSocket Room Server. */
  async listPublicRooms(opts?: { wsUrl?: string; timeoutMs?: number }): Promise<PublicCoopRoomSummary[]> {
    const targetWsUrl = (opts?.wsUrl ?? this.wsServerUrl).trim();
    if (!targetWsUrl) {
      throw new Error("Chưa cấu hình địa chỉ WebSocket Server.");
    }
    if (isHttpsPublicPage() && !/^wss:\/\//i.test(targetWsUrl)) {
      throw new Error("Trang HTTPS cần địa chỉ Server dạng wss://.");
    }
    const timeoutMs = Math.max(500, opts?.timeoutMs ?? 3_500);

    if (this.mode === "ws" && this.ws && this.ws.readyState === 1 && !opts?.wsUrl) {
      return new Promise((resolve, reject) => {
        const waiter = {
          resolve,
          reject,
          timer: setTimeout(() => {
            this.publicRoomWaiters.delete(waiter);
            reject(new Error("Quá thời gian tải danh sách phòng."));
          }, timeoutMs),
        };
        this.publicRoomWaiters.add(waiter);
        try {
          this.ws!.send(JSON.stringify({ op: "list_rooms" } satisfies WsClientToServerMsg));
        } catch (err) {
          clearTimeout(waiter.timer);
          this.publicRoomWaiters.delete(waiter);
          reject(err instanceof Error ? err : new Error("Không thể gửi yêu cầu danh sách phòng."));
        }
      });
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let sock: WebSocketLike | null = null;
      const cleanup = () => {
        if (sock) {
          detachWebSocketHandlers(sock);
          try {
            sock.close();
          } catch {
            // ignore close error
          }
          sock = null;
        }
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Quá thời gian tải danh sách phòng."));
      }, timeoutMs);

      try {
        sock = this.wsFactory(targetWsUrl);
      } catch (err) {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error("Không thể kết nối Server Co-op."));
        return;
      }

      sock.onopen = () => {
        if (settled || !sock) return;
        try {
          sock.send(JSON.stringify({ op: "list_rooms" } satisfies WsClientToServerMsg));
        } catch (err) {
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(err instanceof Error ? err : new Error("Không thể tải danh sách phòng."));
        }
      };
      sock.onmessage = (ev) => {
        if (settled) return;
        let msg: WsServerToClientMsg;
        try {
          msg = JSON.parse(String(ev.data)) as WsServerToClientMsg;
        } catch {
          return;
        }
        if (msg.op === "rooms_list") {
          settled = true;
          clearTimeout(timer);
          cleanup();
          resolve(Array.isArray(msg.rooms) ? msg.rooms : []);
        } else if (msg.op === "error") {
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(new Error(msg.message));
        }
      };
      sock.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error(`Không thể kết nối Server (${targetWsUrl}).`));
      };
      sock.onclose = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error(`Kết nối tới Server (${targetWsUrl}) đã đóng.`));
      };
    });
  }

  private _sendCloudPacketImmediate(env: CloudPacketEnvelope) {
    const ch = this.cloudChannel;
    if (!ch) return;
    void ch
      .send({
        type: "broadcast",
        event: "coop_pkt",
        payload: env,
      })
      .catch(() => {});
  }

  private _sendViaCloudRelay(env: CloudPacketEnvelope) {
    if (!this.cloudChannel) return;
    const pktType = env.packet.type;
    if (!HIGH_FREQ_RELAY_TYPES.has(pktType)) {
      this._sendCloudPacketImmediate(env);
      return;
    }
    const key = `${pktType}:${env.targetId ?? "all"}:${env.excludeId ?? ""}`;
    const now = Date.now();
    const lastAt = this.cloudLastSentAt.get(key) ?? 0;
    const elapsed = now - lastAt;
    if (elapsed >= CLOUD_RELAY_MIN_INTERVAL_MS && !this.cloudPendingTimers.has(key)) {
      this.cloudLastSentAt.set(key, now);
      this._sendCloudPacketImmediate(env);
      return;
    }
    this.cloudPendingPayloads.set(key, env);
    if (!this.cloudPendingTimers.has(key)) {
      const waitMs = Math.max(20, CLOUD_RELAY_MIN_INTERVAL_MS - elapsed);
      const timer = setTimeout(() => {
        this.cloudPendingTimers.delete(key);
        const queued = this.cloudPendingPayloads.get(key);
        this.cloudPendingPayloads.delete(key);
        if (!queued || this.status !== "connected") return;
        this.cloudLastSentAt.set(key, Date.now());
        this._sendCloudPacketImmediate(queued);
      }, waitMs);
      this.cloudPendingTimers.set(key, timer);
    }
  }

  /** Sends a game packet to Host (if Guest) or broadcasts to all Guests (if Host), or to a specific `targetId`. */
  send(packet: NetGamePacket, targetId?: string) {
    if (this.status !== "connected") return;

    if (packet.type === "player_state") {
      if (!targetId) {
        const now = Date.now();
        if (
          this.lastSentPlayerState &&
          packet.mapId === this.lastSentPlayerMapId &&
          now - this.lastSentPlayerAt < COOP_IDLE_HEARTBEAT_MS &&
          isIdleDirtyCheckEligible(packet.player) &&
          matchesCompactIdlePlayer(packet.player, this.lastSentPlayerState)
        ) {
          return;
        }
        const compactPlayer = compactPlayerSnapshot(packet.player);
        this.lastSentPlayerState = compactPlayer;
        this.lastSentPlayerMapId = packet.mapId;
        this.lastSentPlayerAt = now;
        packet = { ...packet, player: compactPlayer };
      } else {
        packet = { ...packet, player: compactPlayerSnapshot(packet.player) };
      }
    }

    if (this.mode === "ws") {
      if (!this.ws || this.ws.readyState !== 1) return;
      const roomWide = !targetId && ROOM_WIDE_PACKET_TYPES.has(packet.type);
      const env: WsClientToServerMsg = {
        op: "relay",
        targetId: roomWide ? undefined : (targetId ?? (this.isHost ? undefined : this.hostId)),
        packet,
      };
      this.ws.send(JSON.stringify(env));
      return;
    }

    // Online Hybrid mode (PeerJS WebRTC P2P + Supabase Realtime Cloud Relay)
    if (this.isHost) {
      if (targetId) {
        const c = this.guestConns.get(targetId);
        if (c?.open) {
          c.send(packet);
          return;
        }
        if (this.cloudGuestIds.has(targetId) && this.cloudChannel) {
          this._sendViaCloudRelay({ fromId: this.localId, targetId, packet });
        }
      } else {
        for (const c of this.guestConns.values()) {
          if (c.open) c.send(packet);
        }
        if (this.cloudGuestIds.size > 0 && this.cloudChannel) {
          this._sendViaCloudRelay({ fromId: this.localId, packet });
        }
      }
      return;
    }

    if (this.hostConn?.open) {
      this.hostConn.send(packet);
    } else if (this.guestCloudRelayActive && this.cloudChannel) {
      this._sendViaCloudRelay({
        fromId: this.localId,
        targetId: targetId ?? this.hostId,
        packet,
      });
    }
  }

  /** Sends a direct WebSocket protocol operation when connected in `ws` mode. */
  sendWs(msg: WsClientToServerMsg): boolean {
    if (this.mode !== "ws" || !this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private _teardownCloudChannel(notifyPeers = false) {
    for (const timer of this.cloudPendingTimers.values()) {
      clearTimeout(timer);
    }
    this.cloudPendingTimers.clear();
    this.cloudPendingPayloads.clear();
    this.cloudLastSentAt.clear();

    const ch = this.cloudChannel;
    this.cloudChannel = null;
    if (ch) {
      if (notifyPeers) {
        try {
          if (this.isHost && this.roomCode) {
            void ch.send({
              type: "broadcast",
              event: "coop_ctrl",
              payload: { op: "room_closed", hostId: this.localId } satisfies CloudCtrlMessage,
            });
          } else if (this.guestCloudRelayActive && this.localId) {
            void ch.send({
              type: "broadcast",
              event: "coop_ctrl",
              payload: { op: "guest_leave", fromId: this.localId } satisfies CloudCtrlMessage,
            });
          }
        } catch {
          // ignore best-effort notify errors
        }
      }
      if (this.supabaseClient) {
        void this.supabaseClient.removeChannel(ch).catch(() => {});
      } else {
        try {
          void ch.unsubscribe?.();
        } catch {
          // ignore
        }
      }
    }
    this.cloudGuestIds.clear();
    this.guestCloudRelayActive = false;
  }

  disconnect() {
    this.sessionEpoch += 1;
    this.wsIntent = null;
    this.wsRejoinToken = "";
    this.wsIsPublic = false;
    this.publicRoom = false;
    this.knownWsMemberIds.clear();
    this._resetOutgoingPlayerCache();
    for (const waiter of this.publicRoomWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("Đã hủy kết nối Co-op."));
    }
    this.publicRoomWaiters.clear();
    if (this.wsRetryTimer !== null) clearTimeout(this.wsRetryTimer);
    this.wsRetryTimer = null;
    for (const timer of this.transientTimers) {
      clearTimeout(timer);
    }
    this.transientTimers.clear();
    if (!this.wsInitialSettled) {
      this.wsInitialSettled = true;
      this.wsInitialReject?.(new Error("Đã hủy kết nối Co-op."));
    }
    this.wsInitialResolve = null;
    this.wsInitialReject = null;
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      detachWebSocketHandlers(sock);
      try {
        if (sock.readyState === 1) {
          const msg: WsClientToServerMsg = { op: "leave_room" };
          sock.send(JSON.stringify(msg));
        }
        sock.close();
      } catch {
        // ignore close errors
      }
    }

    this._teardownCloudChannel(this.status === "connected");

    for (const c of this.guestConns.values()) {
      detachEventEmitter(c);
      try {
        c.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    this.announcedPeers.clear();

    if (this.hostConn) {
      detachEventEmitter(this.hostConn);
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    if (this.peer) {
      detachEventEmitter(this.peer);
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.peerOpenReady = false;

    const wasConnected = this.status !== "offline";
    this.isHost = false;
    this.hostId = "";
    this.roomCode = "";
    this.peerStepState.clear();
    if (wasConnected) {
      this._setStatus("offline", "Đã rời phòng Co-op.");
    }
  }

  /** Builds a shareable invite link (`?room=XXXXXX`) for the current web URL! */
  getInviteUrl(): string {
    if (typeof window === "undefined" || !this.roomCode) return this.roomCode;
    const u = new URL(window.location.href);
    u.searchParams.set("room", this.roomCode);
    if (this.mode === "ws" && this.wsServerUrl && (!isHttpsPublicPage() || !isLoopbackEndpointUrl(this.wsServerUrl))) {
      u.searchParams.set("ws", this.wsServerUrl);
    } else {
      u.searchParams.delete("ws");
    }
    return u.toString();
  }

  private _connectWs(op: "create_room" | "join_room", code: string, isPublic = false): Promise<string> {
    if (isHttpsPublicPage() && !/^wss:\/\//i.test(this.wsServerUrl)) {
      const msg = "Trang HTTPS cần địa chỉ Server dạng wss://.";
      this._setStatus("error", msg);
      return Promise.reject(new Error(msg));
    }
    return new Promise((resolve, reject) => {
      this.wsRejoinToken = "";
      this.wsIsPublic = isPublic;
      this.knownWsMemberIds.clear();
      this.wsIntent = {
        op,
        code,
        ...(isPublic ? { isPublic: true } : {}),
      };
      this.wsRetryAttempt = 0;
      this.wsRetryAfterMs = 0;
      this.wsInitialSettled = false;
      this.wsInitialResolve = resolve;
      this.wsInitialReject = reject;
      this._openWsAttempt();
    });
  }

  private _openWsAttempt() {
    const intent = this.wsIntent;
    if (!intent) return;
    const epoch = this.sessionEpoch;
    let sock: WebSocketLike;
    try {
      sock = this.wsFactory(this.wsServerUrl);
    } catch {
      this._scheduleWsReconnect();
      return;
    }
    if (this.ws && this.ws !== sock) {
      detachWebSocketHandlers(this.ws);
    }
    this.ws = sock;

    sock.onopen = () => {
      if (this.ws !== sock || epoch !== this.sessionEpoch) return;
      const hello: WsClientToServerMsg =
        intent.op === "create_room"
          ? {
              op: "create_room",
              roomCode: intent.code,
              name: this.playerName,
              ...(intent.rejoinToken ? { rejoinToken: intent.rejoinToken } : {}),
              ...(intent.isPublic ? { isPublic: true } : {}),
            }
          : {
              op: "join_room",
              roomCode: intent.code,
              name: this.playerName,
              ...(intent.rejoinToken ? { rejoinToken: intent.rejoinToken } : {}),
            };
      sock.send(JSON.stringify(hello));
    };

    sock.onmessage = (ev) => {
      if (this.ws !== sock || epoch !== this.sessionEpoch) return;
      let msg: WsServerToClientMsg;
      try {
        msg = JSON.parse(String(ev.data)) as WsServerToClientMsg;
      } catch {
        return;
      }

      if (msg.op === "room_ready") {
        const prevCode = this.roomCode;
        const prevLocalId = this.localId;
        const wasSettled = this.wsInitialSettled;
        const switchedRoom = Boolean(prevCode) && prevCode !== msg.roomCode;
        const nextMembers = Array.isArray(msg.memberIds) ? msg.memberIds : null;

        this.roomCode = msg.roomCode;
        this.localId = msg.clientId;
        this.isHost = msg.isHost;
        this.hostId = msg.hostId;
        if (typeof msg.rejoinToken === "string" && msg.rejoinToken) {
          this.wsRejoinToken = msg.rejoinToken;
        }
        if (typeof msg.isPublic === "boolean") {
          this.wsIsPublic = msg.isPublic;
          this.publicRoom = msg.isPublic;
        }
        this.wsRetryAttempt = 0;
        this.wsRetryAfterMs = 0;
        this.wsIntent = {
          op: msg.isHost ? "create_room" : "join_room",
          code: msg.roomCode,
          ...(this.wsRejoinToken ? { rejoinToken: this.wsRejoinToken } : {}),
          ...(msg.isHost && this.wsIsPublic ? { isPublic: true } : {}),
        };
        this._resetOutgoingPlayerCache();
        if (this.wsRetryTimer !== null) clearTimeout(this.wsRetryTimer);
        this.wsRetryTimer = null;
        if (!this.wsInitialSettled) {
          this.wsInitialSettled = true;
          this.wsInitialResolve?.(msg.roomCode);
          this.wsInitialResolve = null;
          this.wsInitialReject = null;
        }
        this._setStatus(
          "connected",
          `Phòng ${msg.roomCode} (${msg.isHost ? "Chủ phòng" : "Thành viên"} · ${msg.memberCount}/${MAX_COOP_PLAYERS})`
        );
        if (switchedRoom) {
          this.knownWsMemberIds = new Set(nextMembers ?? []);
          this.cb.onRoomSwitched?.(prevCode, msg.roomCode);
        } else if (wasSettled && nextMembers) {
          const nextSet = new Set(nextMembers);
          for (const oldId of this.knownWsMemberIds) {
            if (oldId !== prevLocalId && oldId !== msg.clientId && !nextSet.has(oldId)) {
              this.peerStepState.delete(oldId);
              this.cb.onPeerLeft(oldId);
            }
          }
          for (const newId of nextSet) {
            if (newId !== prevLocalId && newId !== msg.clientId && !this.knownWsMemberIds.has(newId)) {
              this.cb.onPeerJoined(newId);
            }
          }
          this.knownWsMemberIds = nextSet;
        } else if (nextMembers) {
          this.knownWsMemberIds = new Set(nextMembers);
        }
      } else if (msg.op === "rooms_list") {
        for (const waiter of this.publicRoomWaiters) {
          clearTimeout(waiter.timer);
          waiter.resolve(Array.isArray(msg.rooms) ? msg.rooms : []);
        }
        this.publicRoomWaiters.clear();
        this.cb.onWsServerMessage?.(msg);
      } else if (msg.op === "peer_joined") {
        this.knownWsMemberIds.add(msg.clientId);
        this._resetOutgoingPlayerCache();
        this.cb.onPeerJoined(msg.clientId);
      } else if (msg.op === "peer_left") {
        this.knownWsMemberIds.delete(msg.clientId);
        this.peerStepState.delete(msg.clientId);
        this.hostId = msg.newHostId;
        if (msg.newHostId === this.localId) {
          this.isHost = true;
          if (this.roomCode) {
            this.wsIntent = {
              op: "create_room",
              code: this.roomCode,
              ...(this.wsRejoinToken ? { rejoinToken: this.wsRejoinToken } : {}),
              ...(this.wsIsPublic ? { isPublic: true } : {}),
            };
          }
        }
        this.cb.onPeerLeft(msg.clientId);
      } else if (msg.op === "relay") {
        this._emitPeerPacket(msg.fromId, msg.packet);
      } else if (
        msg.op === "dungeon_config_sync" ||
        msg.op === "dungeon_start_ack" ||
        msg.op === "dungeon_error" ||
        msg.op === "trading_lobby_ack" ||
        msg.op === "friend_sync_ack"
      ) {
        this.cb.onWsServerMessage?.(msg);
        if (msg.op === "dungeon_error") {
          this._emitPeerPacket(this.hostId || "server", {
            type: "dungeon_error",
            code: msg.code,
            reason: msg.reason,
            requiredLevel: msg.requiredLevel,
            highestUnlocked: msg.highestUnlocked ?? null,
          });
        } else if (msg.op === "trading_lobby_ack") {
          this._emitPeerPacket(this.hostId || "server", {
            type: "trading_lobby_tier",
            playerId: this.localId,
            tierId: msg.tierId,
            minLevel: msg.minLevel,
            instanceId: msg.instanceId,
            ok: msg.ok,
            reason: msg.reason,
          });
        }
      } else if (msg.op === "server_shutdown") {
        this.wsRetryAfterMs = Math.max(0, msg.retryAfterMs);
        this._setStatus("connecting", "Máy chủ đang khởi động lại; đang tự kết nối lại.");
        sock.close();
      } else if (msg.op === "error") {
        this.wsIntent = null;
        this._clearWsRoomOnTerminalError();
        this._setStatus("error", msg.message);
        if (!this.wsInitialSettled) {
          this.wsInitialSettled = true;
          this.wsInitialReject?.(new Error(msg.message));
          this.wsInitialResolve = null;
          this.wsInitialReject = null;
        }
      }
    };

    sock.onerror = () => {
      if (this.ws !== sock || epoch !== this.sessionEpoch) return;
      this._setStatus("connecting", "Đang kết nối máy chủ, vui lòng chờ...");
      this._scheduleWsReconnect();
    };

    sock.onclose = () => {
      detachWebSocketHandlers(sock);
      if (this.ws === sock) {
        this.ws = null;
        if (epoch !== this.sessionEpoch || !this.wsIntent) return;
        this._setStatus("connecting", "Đang kết nối lại máy chủ...");
        this._scheduleWsReconnect();
      }
    };
  }

  private _clearWsRoomOnTerminalError(): void {
    const prevCode = this.roomCode;
    const prevLocalId = this.localId;
    const stalePeerIds = Array.from(this.knownWsMemberIds).filter(
      (id) => Boolean(id) && id !== prevLocalId
    );
    this.roomCode = "";
    this.isHost = false;
    this.hostId = "";
    this.wsRejoinToken = "";
    this.knownWsMemberIds.clear();
    this.peerStepState.clear();
    for (const peerId of stalePeerIds) {
      this.cb.onPeerLeft(peerId);
    }
    if (prevCode) {
      this.cb.onRoomSwitched?.(prevCode, "");
    }
  }

  private _scheduleWsReconnect() {
    if (!this.wsIntent || this.wsRetryTimer !== null) return;
    const maxRetries = !this.wsInitialSettled ? 2 : 12;
    if (this.wsRetryAttempt >= maxRetries) {
      const error = new Error(`Không thể kết nối Server (${this.wsServerUrl}).`);
      this.wsIntent = null;
      this._clearWsRoomOnTerminalError();
      this._setStatus("error", error.message);
      if (!this.wsInitialSettled) {
        this.wsInitialSettled = true;
        this.wsInitialReject?.(error);
        this.wsInitialResolve = null;
        this.wsInitialReject = null;
      }
      return;
    }
    const epoch = this.sessionEpoch;
    const baseDelay = !this.wsInitialSettled
      ? 800 * 2 ** Math.min(this.wsRetryAttempt, 2)
      : Math.min(30_000, 1_000 * 2 ** Math.min(this.wsRetryAttempt, 5));
    const jitter = !this.wsInitialSettled ? Math.floor(Math.random() * 250) : Math.floor(Math.random() * 1_000);
    const delay = Math.max(baseDelay, this.wsRetryAfterMs) + jitter;
    this.wsRetryAttempt += 1;
    this.wsRetryAfterMs = 0;
    this._setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ...");
    this.wsRetryTimer = setTimeout(() => {
      this.wsRetryTimer = null;
      if (epoch !== this.sessionEpoch || !this.wsIntent) return;
      this._openWsAttempt();
    }, delay);
  }

  private _attachHostPeerEvents(peer: Peer, hostPeerId: string) {
    peer.on("connection", (conn) => {
      const totalRemote = this.guestConns.size + this.cloudGuestIds.size;
      if (totalRemote + 1 >= MAX_COOP_PLAYERS && !this.cloudGuestIds.has(conn.peer)) {
        conn.on("open", () => {
          detachEventEmitter(conn);
          conn.close();
        });
        return;
      }
      conn.on("open", () => {
        this.cloudGuestIds.delete(conn.peer);
        this.guestConns.set(conn.peer, conn);
        this._updateOnlineMemberStatusDetail();
        this._notifyPeerJoinedOnce(conn.peer);
      });
      conn.on("data", (raw) => {
        const pkt = raw as NetGamePacket;
        if (!pkt || typeof pkt !== "object" || !("type" in pkt)) return;
        this._handleHostIncomingPacket(conn.peer, pkt);
      });
      const cleanup = () => {
        detachEventEmitter(conn);
        if (this.guestConns.delete(conn.peer)) {
          this.peerStepState.delete(conn.peer);
          this.announcedPeers.delete(conn.peer);
          this._updateOnlineMemberStatusDetail();
          this.cb.onPeerLeft(conn.peer);
          const leftPkt: NetGamePacket = { type: "peer_left", playerId: conn.peer };
          for (const c of this.guestConns.values()) {
            if (c.open) c.send(leftPkt);
          }
          if (this.cloudGuestIds.size > 0 && this.cloudChannel) {
            this._sendViaCloudRelay({ fromId: this.localId, packet: leftPkt });
          }
        }
      };
      conn.on("close", cleanup);
      conn.on("error", cleanup);
    });

    peer.on("disconnected", () => {
      if (this.peer === peer && !peer.destroyed && this.status === "connected") {
        try {
          peer.reconnect();
        } catch {
          // ignore reconnect failures when Cloud Relay is handling traffic
        }
      }
    });

    // Keep track of whether PeerJS signaling stays ready
    if (peer.id === hostPeerId && peer.open) {
      this.peerOpenReady = true;
    }
  }

  private _handleHostIncomingPacket(senderId: string, pkt: NetGamePacket) {
    if (pkt.type === "voice_signal" && pkt.targetId && pkt.targetId !== this.localId) {
      const targetConn = this.guestConns.get(pkt.targetId);
      if (targetConn?.open) {
        targetConn.send({ ...pkt, fromId: senderId });
      } else if (this.cloudGuestIds.has(pkt.targetId) && this.cloudChannel) {
        this._sendViaCloudRelay({
          fromId: this.localId,
          targetId: pkt.targetId,
          packet: { ...pkt, fromId: senderId },
        });
      }
      return;
    }

    this._emitPeerPacket(senderId, pkt);

    if (ROOM_WIDE_PACKET_TYPES.has(pkt.type)) {
      for (const [otherId, otherConn] of this.guestConns) {
        if (otherId !== senderId && otherConn.open) {
          otherConn.send(pkt);
        }
      }
      if (this.cloudGuestIds.size > 0 && this.cloudChannel) {
        this._sendViaCloudRelay({
          fromId: senderId,
          excludeId: senderId,
          packet: pkt,
        });
      }
    }
  }

  private _handleHostCloudGuestDeparture(guestId: string) {
    const removedCloud = this.cloudGuestIds.delete(guestId);
    const removedPeer = this.announcedPeers.delete(guestId);
    if (!removedCloud && !removedPeer) return;
    this.peerStepState.delete(guestId);
    this._updateOnlineMemberStatusDetail();
    this.cb.onPeerLeft(guestId);
    const leftPkt: NetGamePacket = { type: "peer_left", playerId: guestId };
    for (const c of this.guestConns.values()) {
      if (c.open) c.send(leftPkt);
    }
    if (this.cloudGuestIds.size > 0 && this.cloudChannel) {
      this._sendViaCloudRelay({ fromId: this.localId, packet: leftPkt });
    }
  }

  private async _hostOnline(code: string, hasCustomCode: boolean, retryAttempt = 0): Promise<string> {
    const sb = this._getSupabaseClient();
    if (!sb) {
      return this._hostWebRtcOnly(code, hasCustomCode, retryAttempt);
    }

    const epoch = this.sessionEpoch;
    const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;
    this.localId = hostPeerId;
    this.hostId = hostPeerId;
    this.roomCode = code;
    this.peerOpenReady = false;

    const ch = sb.channel(`pixtel-coop-room:${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: hostPeerId },
      },
    });
    this.cloudChannel = ch;

    ch.on("presence", { event: "leave" }, ({ leftPresences }) => {
      if (epoch !== this.sessionEpoch || !this.isHost) return;
      for (const item of leftPresences ?? []) {
        const rec = item as { id?: string; role?: string };
        const leftId = typeof rec?.id === "string" ? rec.id : "";
        if (leftId && rec.role !== "host" && this.cloudGuestIds.has(leftId)) {
          this._handleHostCloudGuestDeparture(leftId);
        }
      }
    });

    ch.on("broadcast", { event: "coop_ctrl" }, ({ payload }) => {
      if (epoch !== this.sessionEpoch || !this.isHost || !payload || typeof payload !== "object") return;
      const ctrl = payload as CloudCtrlMessage;
      if (ctrl.op === "join_req") {
        const activeGuests = new Set<string>([...this.guestConns.keys(), ...this.cloudGuestIds]);
        if (!activeGuests.has(ctrl.fromId) && activeGuests.size + 1 >= MAX_COOP_PLAYERS) {
          void ch
            .send({
              type: "broadcast",
              event: "coop_ctrl",
              payload: {
                op: "join_reject",
                targetId: ctrl.fromId,
                reason: `Phòng [${code}] đã đầy (${MAX_COOP_PLAYERS}/${MAX_COOP_PLAYERS})!`,
              } satisfies CloudCtrlMessage,
            })
            .catch(() => {});
          return;
        }
        void ch
          .send({
            type: "broadcast",
            event: "coop_ctrl",
            payload: {
              op: "join_ack",
              targetId: ctrl.fromId,
              hostId: this.localId,
              roomCode: this.roomCode,
              peerAvailable: this.peerOpenReady,
            } satisfies CloudCtrlMessage,
          })
          .catch(() => {});
      } else if (ctrl.op === "cloud_ready") {
        if (this.guestConns.has(ctrl.fromId)) return;
        const activeGuests = new Set<string>([...this.guestConns.keys(), ...this.cloudGuestIds]);
        if (!activeGuests.has(ctrl.fromId) && activeGuests.size + 1 >= MAX_COOP_PLAYERS) return;
        this.cloudGuestIds.add(ctrl.fromId);
        this._updateOnlineMemberStatusDetail();
        this._notifyPeerJoinedOnce(ctrl.fromId);
      } else if (ctrl.op === "guest_leave") {
        this._handleHostCloudGuestDeparture(ctrl.fromId);
      }
    });

    ch.on("broadcast", { event: "coop_pkt" }, ({ payload }) => {
      if (epoch !== this.sessionEpoch || !this.isHost || !payload || typeof payload !== "object") return;
      const env = payload as CloudPacketEnvelope;
      if (!env.packet || env.fromId === this.localId) return;
      if (env.targetId && env.targetId !== this.localId) return;
      if (!this.guestConns.has(env.fromId) && !this.cloudGuestIds.has(env.fromId)) {
        this.cloudGuestIds.add(env.fromId);
        this._updateOnlineMemberStatusDetail();
        this._notifyPeerJoinedOnce(env.fromId);
      }
      this._handleHostIncomingPacket(env.fromId, env.packet);
    });

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const subTimer = this._trackTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error("Quá thời gian kết nối phòng Online."));
          }
        }, 7500);

        ch.subscribe(async (status, err) => {
          if (epoch !== this.sessionEpoch) {
            this._clearTrackedTimeout(subTimer);
            if (!settled) {
              settled = true;
              reject(new Error("Đã hủy kết nối Co-op."));
            }
            return;
          }
          if (status === "SUBSCRIBED") {
            this._clearTrackedTimeout(subTimer);
            try {
              await ch.track({
                role: "host",
                id: hostPeerId,
                name: this.playerName,
                peerAvailable: this.peerOpenReady,
                ts: Date.now(),
              });
            } catch {
              // broadcast channel works even if presence tracking fails
            }
            if (!settled) {
              settled = true;
              resolve();
            }
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            this._clearTrackedTimeout(subTimer);
            if (!settled) {
              settled = true;
              reject(err instanceof Error ? err : new Error("Không thể mở kênh phòng Online."));
            }
          }
        });
      });
    } catch {
      if (epoch !== this.sessionEpoch) {
        throw new Error("Đã hủy kết nối Co-op.");
      }
      this._teardownCloudChannel(false);
      return this._hostWebRtcOnly(code, hasCustomCode, retryAttempt);
    }

    if (epoch !== this.sessionEpoch) {
      throw new Error("Đã hủy kết nối Co-op.");
    }

    this._setStatus("connected", `Phòng [${code}] (1/${MAX_COOP_PLAYERS} người)`);

    // Best-effort parallel PeerJS listener so LAN/unblocked peers can still use low-latency WebRTC DataChannels
    const hasWebRtc = typeof RTCPeerConnection === "function" && !this.options?.disablePeerJs;
    if (hasWebRtc) {
      try {
        const PeerCtor = await loadPeerConstructor();
        if (epoch !== this.sessionEpoch) {
          throw new Error("Đã hủy kết nối Co-op.");
        }
        const peer = new PeerCtor(hostPeerId, {
          debug: 0,
          config: { iceServers: DEFAULT_ICE_SERVERS },
        });
        this.peer = peer;
        this._attachHostPeerEvents(peer, hostPeerId);
        peer.on("open", () => {
          if (epoch !== this.sessionEpoch || this.peer !== peer) return;
          this.peerOpenReady = true;
          void ch
            .track({
              role: "host",
              id: hostPeerId,
              name: this.playerName,
              peerAvailable: true,
              ts: Date.now(),
            })
            .catch(() => {});
        });
        peer.on("error", () => {
          // Cloud Relay stays connected cleanly even when PeerJS signaling is unreachable
          if (this.peer === peer) {
            this.peerOpenReady = false;
          }
        });
      } catch (err) {
        if (epoch !== this.sessionEpoch) {
          throw err;
        }
        this.peerOpenReady = false;
      }
    } else {
      this.peerOpenReady = false;
    }

    return code;
  }

  private async _hostWebRtcOnly(code: string, hasCustomCode = false, retryAttempt = 0): Promise<string> {
    if (this.options?.disablePeerJs) {
      const msg = "Không mở được phòng Online. Hãy kiểm tra mạng hoặc thử lại.";
      this._setStatus("error", msg);
      throw new Error(msg);
    }
    const epoch = this.sessionEpoch;
    let PeerCtor: PeerConstructor;
    try {
      PeerCtor = await loadPeerConstructor();
    } catch {
      if (epoch !== this.sessionEpoch) {
        throw new Error("Đã hủy kết nối Co-op.");
      }
      const msg = "Không mở được phòng Online. Hãy kiểm tra mạng hoặc thử lại.";
      this._setStatus("error", msg);
      throw new Error(msg);
    }
    if (epoch !== this.sessionEpoch) {
      throw new Error("Đã hủy kết nối Co-op.");
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;
      const peer = new PeerCtor(hostPeerId, {
        debug: 0,
        config: { iceServers: DEFAULT_ICE_SERVERS },
      });
      this.peer = peer;

      const openTimeout = this._trackTimeout(() => {
        if (!settled && epoch === this.sessionEpoch) {
          settled = true;
          detachEventEmitter(peer);
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          const msg = "Không mở được phòng Online. Hãy kiểm tra mạng hoặc thử lại.";
          this._setStatus("error", msg);
          reject(new Error(msg));
        }
      }, 8000);

      peer.on("open", () => {
        this._clearTrackedTimeout(openTimeout);
        if (epoch !== this.sessionEpoch) {
          detachEventEmitter(peer);
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          return;
        }
        this.localId = hostPeerId;
        this.hostId = hostPeerId;
        this.roomCode = code;
        this.peerOpenReady = true;
        settled = true;
        this._attachHostPeerEvents(peer, hostPeerId);
        this._setStatus("connected", `Phòng [${code}] (1/${MAX_COOP_PLAYERS} người)`);
        resolve(code);
      });

      peer.on("error", (err) => {
        this._clearTrackedTimeout(openTimeout);
        if (epoch !== this.sessionEpoch) return;
        if (err.type === "unavailable-id" && !hasCustomCode && retryAttempt < 2 && !settled) {
          settled = true;
          detachEventEmitter(peer);
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          const nextCode = generateRoomCode(6);
          this.roomCode = nextCode;
          void this._hostWebRtcOnly(nextCode, false, retryAttempt + 1).then(resolve, reject);
          return;
        }
        const msg =
          err.type === "unavailable-id"
            ? `Mã phòng ${code} đang bận, hãy thử lại!`
            : "Không mở được phòng Online. Hãy kiểm tra mạng hoặc thử lại.";
        this._setStatus("error", msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  private async _joinOnline(code: string): Promise<string> {
    const sb = this._getSupabaseClient();
    if (!sb) {
      return this._joinWebRtcOnly(code, 9000);
    }

    const epoch = this.sessionEpoch;
    const guestId = `${PEER_ROOM_PREFIX}g-${Math.random().toString(36).slice(2, 9)}`;
    const expectedHostId = `${PEER_ROOM_PREFIX}${code}`;
    this.localId = guestId;
    this.hostId = expectedHostId;

    const ch = sb.channel(`pixtel-coop-room:${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: guestId },
      },
    });
    this.cloudChannel = ch;

    let ctrlAckResolve: ((ack: { hostId: string; peerAvailable: boolean }) => void) | null = null;
    let ctrlAckReject: ((err: Error) => void) | null = null;
    let seenHostPresence: { hostId: string; peerAvailable: boolean } | null = null;
    const ctrlAckPromise = new Promise<{ hostId: string; peerAvailable: boolean }>((resolve, reject) => {
      ctrlAckResolve = resolve;
      ctrlAckReject = reject;
    });

    const scanHostPresence = () => {
      if (epoch !== this.sessionEpoch) return;
      const state = ch.presenceState();
      for (const entries of Object.values(state)) {
        for (const raw of entries ?? []) {
          const rec = raw as { role?: string; id?: string; peerAvailable?: boolean };
          if (rec?.role === "host" && typeof rec.id === "string" && rec.id) {
            seenHostPresence = {
              hostId: rec.id,
              peerAvailable: Boolean(rec.peerAvailable),
            };
            return;
          }
        }
      }
    };

    ch.on("presence", { event: "sync" }, scanHostPresence);

    ch.on("presence", { event: "leave" }, ({ leftPresences }) => {
      if (epoch !== this.sessionEpoch || this.status !== "connected" || !this.guestCloudRelayActive) return;
      for (const item of leftPresences ?? []) {
        const rec = item as { role?: string; id?: string };
        if (rec?.role === "host" || rec?.id === this.hostId) {
          this.disconnect();
          this._setStatus("offline", "Chủ phòng đã đóng phòng Co-op.");
          return;
        }
      }
    });

    ch.on("broadcast", { event: "coop_ctrl" }, ({ payload }) => {
      if (epoch !== this.sessionEpoch || !payload || typeof payload !== "object") return;
      const ctrl = payload as CloudCtrlMessage;
      if (ctrl.op === "join_ack" && ctrl.targetId === guestId) {
        ctrlAckResolve?.({ hostId: ctrl.hostId, peerAvailable: ctrl.peerAvailable });
        ctrlAckResolve = null;
        ctrlAckReject = null;
      } else if (ctrl.op === "join_reject" && ctrl.targetId === guestId) {
        ctrlAckReject?.(new Error(ctrl.reason || `Không thể vào phòng [${code}].`));
        ctrlAckResolve = null;
        ctrlAckReject = null;
      } else if (ctrl.op === "room_closed" && ctrl.hostId === this.hostId && this.guestCloudRelayActive) {
        this.disconnect();
        this._setStatus("offline", "Chủ phòng đã đóng phòng Co-op.");
      }
    });

    ch.on("broadcast", { event: "coop_pkt" }, ({ payload }) => {
      if (epoch !== this.sessionEpoch || !this.guestCloudRelayActive || !payload || typeof payload !== "object") return;
      const env = payload as CloudPacketEnvelope;
      if (!env.packet) return;
      if (env.fromId === this.localId || env.excludeId === this.localId) return;
      if (env.targetId && env.targetId !== this.localId) return;
      this._emitPeerPacket(env.fromId || this.hostId, env.packet);
    });

    let subscribed = false;
    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const t = this._trackTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error("cloud_sub_timeout"));
          }
        }, 6000);
        ch.subscribe(async (status) => {
          if (epoch !== this.sessionEpoch) {
            this._clearTrackedTimeout(t);
            if (!settled) {
              settled = true;
              reject(new Error("Đã hủy kết nối Co-op."));
            }
            return;
          }
          if (status === "SUBSCRIBED") {
            this._clearTrackedTimeout(t);
            try {
              await ch.track({ role: "guest", id: guestId, name: this.playerName, ts: Date.now() });
            } catch {
              // ignore track failures
            }
            if (!settled) {
              settled = true;
              resolve();
            }
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            this._clearTrackedTimeout(t);
            if (!settled) {
              settled = true;
              reject(new Error("cloud_sub_error"));
            }
          }
        });
      });
      subscribed = true;
    } catch {
      this._teardownCloudChannel(false);
    }

    if (epoch !== this.sessionEpoch) {
      throw new Error("Đã hủy kết nối Co-op.");
    }

    if (subscribed) {
      scanHostPresence();
      const sendReq = () => {
        void ch
          .send({
            type: "broadcast",
            event: "coop_ctrl",
            payload: { op: "join_req", fromId: guestId, name: this.playerName } satisfies CloudCtrlMessage,
          })
          .catch(() => {});
      };
      sendReq();
      const rePingTimer = this._trackTimeout(sendReq, 650);
      let ackTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

      let ack: { hostId: string; peerAvailable: boolean } | null = null;
      let rejectedReason: string | null = null;
      try {
        ack = await Promise.race([
          ctrlAckPromise,
          new Promise<null>((resolve) => {
            ackTimeoutTimer = this._trackTimeout(() => resolve(null), 2400);
          }),
        ]);
      } catch (err) {
        rejectedReason = err instanceof Error ? err.message : `Không thể vào phòng [${code}].`;
      } finally {
        this._clearTrackedTimeout(rePingTimer);
        this._clearTrackedTimeout(ackTimeoutTimer);
      }

      if (rejectedReason) {
        this.disconnect();
        this._setStatus("error", rejectedReason);
        throw new Error(rejectedReason);
      }

      if (epoch !== this.sessionEpoch) {
        throw new Error("Đã hủy kết nối Co-op.");
      }

      if (!ack && seenHostPresence) {
        ack = seenHostPresence;
      }

      if (ack) {
        this.hostId = ack.hostId;
        if (ack.peerAvailable) {
          const p2pOk = await this._tryGuestPeerJsRace(code, ack.hostId, guestId, 2200, epoch);
          if (epoch !== this.sessionEpoch) {
            throw new Error("Đã hủy kết nối Co-op.");
          }
          if (p2pOk) {
            this._teardownCloudChannel(false);
            this._setStatus("connected", `Đã vào phòng [${code}]!`);
            return code;
          }
        }

        // Seamless Cloud Relay fallback (works across 4G/symmetric NAT/firewalls)
        this.guestCloudRelayActive = true;
        void ch
          .send({
            type: "broadcast",
            event: "coop_ctrl",
            payload: { op: "cloud_ready", fromId: guestId, name: this.playerName } satisfies CloudCtrlMessage,
          })
          .catch(() => {});
        this._setStatus("connected", `Đã vào phòng [${code}]!`);
        return code;
      }

      // Host wasn't visible on Supabase channel within 2.6s -> clean up and try legacy PeerJS probe briefly
      this._teardownCloudChannel(false);
    }

    return this._joinWebRtcOnly(code, 5500);
  }

  private _tryGuestPeerJsRace(
    code: string,
    hostPeerId: string,
    guestPeerId: string,
    timeoutMs: number,
    epoch: number
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      let peer: Peer | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this._clearTrackedTimeout(timer);
        if (!ok && peer) {
          detachEventEmitter(peer);
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          if (this.hostConn) {
            detachEventEmitter(this.hostConn);
            this.hostConn = null;
          }
        }
        resolve(ok);
      };

      if (this.options?.disablePeerJs || typeof RTCPeerConnection !== "function") {
        settled = true;
        resolve(false);
        return;
      }

      timer = this._trackTimeout(() => finish(false), timeoutMs);

      void loadPeerConstructor()
        .then((PeerCtor) => {
          if (settled || epoch !== this.sessionEpoch || this.roomCode !== code) {
            finish(false);
            return;
          }
          try {
            peer = new PeerCtor(guestPeerId, {
              debug: 0,
              config: { iceServers: DEFAULT_ICE_SERVERS },
            });
            this.peer = peer;
          } catch {
            finish(false);
            return;
          }

          peer.on("open", () => {
            if (settled || epoch !== this.sessionEpoch || !peer) return;
            const conn = peer.connect(hostPeerId, { reliable: true });
            this.hostConn = conn;

            conn.on("open", () => {
              if (epoch !== this.sessionEpoch) {
                finish(false);
                return;
              }
              finish(true);
            });

            conn.on("data", (raw) => {
              const pkt = raw as NetGamePacket;
              if (!pkt || typeof pkt !== "object" || !("type" in pkt)) return;
              this._emitPeerPacket(hostPeerId, pkt);
            });

            conn.on("close", () => {
              detachEventEmitter(conn);
              if (this.status === "connected" && this.hostConn === conn) {
                this.disconnect();
                this._setStatus("offline", "Chủ phòng đã đóng phòng Co-op.");
              }
            });

            conn.on("error", () => finish(false));
          });

          peer.on("error", () => finish(false));
          if (this.roomCode !== code) finish(false);
        })
        .catch(() => finish(false));
    });
  }

  private async _joinWebRtcOnly(code: string, timeoutMs = 9000): Promise<string> {
    if (this.options?.disablePeerJs) {
      const m = `Không tìm thấy phòng [${code}] hoặc chủ phòng đã thoát!`;
      this._setStatus("error", m);
      throw new Error(m);
    }
    const epoch = this.sessionEpoch;
    let PeerCtor: PeerConstructor;
    try {
      PeerCtor = await loadPeerConstructor();
    } catch {
      if (epoch !== this.sessionEpoch) {
        throw new Error("Đã hủy kết nối Co-op.");
      }
      const m = `Không thể kết nối vào phòng [${code}].`;
      this._setStatus("error", m);
      throw new Error(m);
    }
    if (epoch !== this.sessionEpoch) {
      throw new Error("Đã hủy kết nối Co-op.");
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const guestPeerId = `${PEER_ROOM_PREFIX}g-${Math.random().toString(36).slice(2, 9)}`;
      const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;

      const peer = new PeerCtor(guestPeerId, {
        debug: 0,
        config: { iceServers: DEFAULT_ICE_SERVERS },
      });
      this.peer = peer;

      const timeout = this._trackTimeout(() => {
        if (!settled && epoch === this.sessionEpoch) {
          settled = true;
          this.disconnect();
          const m = `Không tìm thấy phòng [${code}] hoặc chủ phòng đã thoát!`;
          this._setStatus("error", m);
          reject(new Error(m));
        }
      }, timeoutMs);

      peer.on("open", (id) => {
        if (epoch !== this.sessionEpoch) {
          this._clearTrackedTimeout(timeout);
          return;
        }
        this.localId = id;
        this.hostId = hostPeerId;
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on("open", () => {
          this._clearTrackedTimeout(timeout);
          if (epoch !== this.sessionEpoch) return;
          settled = true;
          this._setStatus("connected", `Đã vào phòng [${code}]!`);
          resolve(code);
        });

        conn.on("data", (raw) => {
          const pkt = raw as NetGamePacket;
          if (!pkt || typeof pkt !== "object" || !("type" in pkt)) return;
          this._emitPeerPacket(hostPeerId, pkt);
        });

        conn.on("close", () => {
          this._clearTrackedTimeout(timeout);
          detachEventEmitter(conn);
          if (this.status === "connected" && epoch === this.sessionEpoch) {
            this.disconnect();
            this._setStatus("offline", "Chủ phòng đã đóng phòng Co-op.");
          }
        });

        conn.on("error", (err) => {
          this._clearTrackedTimeout(timeout);
          if (epoch !== this.sessionEpoch) return;
          this._setStatus("error", `Không thể kết nối vào phòng [${code}].`);
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
      });

      peer.on("error", (err) => {
        this._clearTrackedTimeout(timeout);
        if (epoch !== this.sessionEpoch) return;
        const m =
          err.type === "peer-unavailable"
            ? `Phòng [${code}] không tồn tại hoặc đã đóng!`
            : `Không thể kết nối (${err.type}).`;
        this._setStatus("error", m);
        if (!settled) {
          settled = true;
          reject(new Error(m));
        }
      });
    });
  }
}

