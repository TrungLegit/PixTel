import Peer, { type DataConnection } from "peerjs";
import {
  MAX_COOP_PLAYERS,
  generateRoomCode,
  normalizeRoomCode,
  type CoopTransportMode,
  type NetGamePacket,
  type WsClientToServerMsg,
  type WsServerToClientMsg,
} from "./protocol";
import { DEFAULT_HERO_NAME, maskChatProfanity, sanitizePlayerName } from "../utils/playerName";
import { sfx, type SpatialSfxKind } from "../audio/chiptuneSynth";
import { NetTelemetry } from "./netTelemetry";

export type CoopConnectionStatus = "offline" | "connecting" | "connected" | "error";

export interface CoopClientCallbacks {
  onStatusChange: (status: CoopConnectionStatus, detail?: string) => void;
  onPacket: (fromId: string, packet: NetGamePacket) => void;
  onPeerJoined: (peerId: string) => void;
  onPeerLeft: (peerId: string) => void;
  onReconnected?: () => void;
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

import { WS_BASE } from "../config/api";

const PEER_ROOM_PREFIX = "pixtel-coop-v27-";
const DEFAULT_WS_SERVER_URL = WS_BASE;

/**
 * Dual-Transport Co-op Network Manager:
 * 1. `webrtc` (Default on HTTPS / GitHub Pages): Serverless P2P DataChannels via PeerJS Cloud using a 6-char Room Code!
 * 2. `ws` (Dedicated Node Server `server/coopServer.ts`): Ultra-low-latency WebSocket Room Relay (`ws://` or `wss://`).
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
  wsServerUrl = DEFAULT_WS_SERVER_URL;
  readonly telemetry = new NetTelemetry();

  private cb: CoopClientCallbacks;
  private wsFactory: WebSocketFactory;
  private listenerPosProvider: (() => { x: number; y: number } | null) | null = null;
  private peerStepState = new Map<string, { walkStep: number; animState: string }>();

  // WebRTC PeerJS state
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();

  // WebSocket state
  private ws: WebSocketLike | null = null;
  private wsIntent: { op: "create_room" | "join_room" | "rejoin_room"; code: string; rejoinToken?: string } | null = null;
  private rejoinToken = "";
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private wsRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private wsRetryAttempt = 0;
  private wsRetryAfterMs = 0;
  private wsInitialSettled = false;
  private wsInitialResolve: ((code: string) => void) | null = null;
  private wsInitialReject: ((error: Error) => void) | null = null;

  constructor(cb: CoopClientCallbacks, customWsFactory?: WebSocketFactory) {
    this.cb = cb;
    this.wsFactory =
      customWsFactory ??
      ((url: string) => new WebSocket(url) as unknown as WebSocketLike);
  }

  /** Registers local player world coordinates so incoming Co-op packets play distance-attenuated spatial SFX. */
  setListenerPositionProvider(provider: (() => { x: number; y: number } | null) | null) {
    this.listenerPosProvider = provider;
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
      } else if (pkt.type === "ping_beacon" && pkt.playerId !== this.localId) {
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
  }): Promise<string> {
    this.disconnect();
    this.mode = opts?.mode ?? this.mode;
    this.playerName = sanitizePlayerName(opts?.playerName ?? this.playerName, DEFAULT_HERO_NAME);
    if (opts?.wsUrl) this.wsServerUrl = opts.wsUrl.trim();

    const desiredCode = normalizeRoomCode(opts?.roomCode || generateRoomCode(6));
    this.roomCode = desiredCode;
    this.isHost = true;
    this._setStatus("connecting", `Đang khởi tạo phòng ${desiredCode}...`);

    if (this.mode === "ws") {
      return this._connectWs("create_room", desiredCode);
    }
    return this._hostWebRtc(desiredCode);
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
      this._setStatus("error", "Mã phòng phải từ 4–8 ký tự chữ/số!");
      throw new Error("Invalid room code");
    }
    this.disconnect();
    this.mode = opts?.mode ?? this.mode;
    this.playerName = sanitizePlayerName(opts?.playerName ?? this.playerName, DEFAULT_HERO_NAME);
    if (opts?.wsUrl) this.wsServerUrl = opts.wsUrl.trim();

    this.roomCode = code;
    this.isHost = false;
    this._setStatus("connecting", `Đang kết nối vào phòng ${code}...`);

    if (this.mode === "ws") {
      return this._connectWs("join_room", code);
    }
    return this._joinWebRtc(code);
  }

  /** Sends a game packet to Host (if Guest) or broadcasts to all Guests (if Host), or to a specific `targetId`. */
  send(packet: NetGamePacket, targetId?: string) {
    if (this.status !== "connected") return;
    const outbound: NetGamePacket =
      packet.type === "chat_message"
        ? { ...packet, text: maskChatProfanity(packet.text).slice(0, 240) }
        : packet;

    if (this.mode === "ws") {
      if (!this.ws || this.ws.readyState !== 1) return;
      const env: WsClientToServerMsg = {
        op: "relay",
        targetId: targetId ?? (this.isHost ? undefined : this.hostId),
        packet: outbound,
      };
      const encoded = JSON.stringify(env);
      this.telemetry.recordTx(encoded.length);
      this.ws.send(encoded);
      return;
    }

    // WebRTC PeerJS mode
    const approxBytes = JSON.stringify(outbound).length;
    if (this.isHost) {
      if (targetId) {
        const c = this.guestConns.get(targetId);
        if (c?.open) {
          this.telemetry.recordTx(approxBytes);
          c.send(outbound);
        }
      } else {
        for (const c of this.guestConns.values()) {
          if (c.open) {
            this.telemetry.recordTx(approxBytes);
            c.send(outbound);
          }
        }
      }
    } else if (this.hostConn?.open) {
      this.telemetry.recordTx(approxBytes);
      this.hostConn.send(outbound);
    }
  }

  disconnect() {
    this.wsIntent = null;
    this.rejoinToken = "";
    this.stopWsPingLoop();
    this.telemetry.reset();
    if (this.wsRetryTimer !== null) clearTimeout(this.wsRetryTimer);
    this.wsRetryTimer = null;
    if (!this.wsInitialSettled) {
      this.wsInitialSettled = true;
      this.wsInitialReject?.(new Error("Đã hủy kết nối Co-op."));
    }
    this.wsInitialResolve = null;
    this.wsInitialReject = null;
    if (this.ws) {
      try {
        if (this.ws.readyState === 1) {
          const msg: WsClientToServerMsg = { op: "leave_room" };
          this.ws.send(JSON.stringify(msg));
        }
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }

    for (const c of this.guestConns.values()) {
      try {
        c.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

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
    if (this.mode === "ws") {
      u.searchParams.set("ws", this.wsServerUrl);
    } else {
      u.searchParams.delete("ws");
    }
    return u.toString();
  }

  private startWsPingLoop() {
    this.stopWsPingLoop();
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === 1) {
        const msg: WsClientToServerMsg = { op: "ping", clientSentAt: Date.now() };
        const encoded = JSON.stringify(msg);
        this.telemetry.recordTx(encoded.length);
        this.ws.send(encoded);
      }
    }, 5_000);
    if (typeof this.pingTimer === "object" && this.pingTimer && "unref" in this.pingTimer) {
      (this.pingTimer as { unref(): void }).unref();
    }
  }

  private stopWsPingLoop() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private _connectWs(op: "create_room" | "join_room", code: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.rejoinToken = "";
      this.wsIntent = { op, code };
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
      let sock: WebSocketLike;
      try {
        sock = this.wsFactory(this.wsServerUrl);
      } catch {
        this._scheduleWsReconnect();
        return;
      }
      this.ws = sock;

      sock.onopen = () => {
        const hello: WsClientToServerMsg =
          intent.op === "rejoin_room" && intent.rejoinToken
            ? { op: "rejoin_room", roomCode: intent.code, rejoinToken: intent.rejoinToken, name: this.playerName }
            : intent.op === "create_room"
              ? { op: "create_room", roomCode: intent.code, name: this.playerName }
              : { op: "join_room", roomCode: intent.code, name: this.playerName };
        const encoded = JSON.stringify(hello);
        this.telemetry.recordTx(encoded.length);
        sock.send(encoded);
      };

      sock.onmessage = (ev) => {
        const rawText = String(ev.data);
        this.telemetry.recordRx(rawText.length);
        let msg: WsServerToClientMsg;
        try {
          msg = JSON.parse(rawText) as WsServerToClientMsg;
        } catch {
          return;
        }

        if (msg.op === "pong") {
          this.telemetry.recordRtt(Date.now() - msg.clientSentAt);
        } else if (msg.op === "room_ready") {
          const isReconnect = this.wsInitialSettled;
          this.roomCode = msg.roomCode;
          this.localId = msg.clientId;
          this.isHost = msg.isHost;
          this.hostId = msg.hostId;
          if (msg.rejoinToken) this.rejoinToken = msg.rejoinToken;
          this.wsRetryAttempt = 0;
          this.wsRetryAfterMs = 0;
          this.wsIntent = this.rejoinToken
            ? { op: "rejoin_room", code: msg.roomCode, rejoinToken: this.rejoinToken }
            : { op: msg.isHost ? "create_room" : "join_room", code: msg.roomCode };
          if (this.wsRetryTimer !== null) clearTimeout(this.wsRetryTimer);
          this.wsRetryTimer = null;
          this.startWsPingLoop();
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
          if (isReconnect) {
            this.cb.onReconnected?.();
          }
        } else if (msg.op === "peer_joined") {
          this.cb.onPeerJoined(msg.clientId);
        } else if (msg.op === "peer_left") {
          this.peerStepState.delete(msg.clientId);
          this.hostId = msg.newHostId;
          if (msg.newHostId === this.localId) {
            this.isHost = true;
          }
          this.cb.onPeerLeft(msg.clientId);
        } else if (msg.op === "relay") {
          this._emitPeerPacket(msg.fromId, msg.packet);
        } else if (msg.op === "server_shutdown") {
          this.wsRetryAfterMs = Math.max(0, msg.retryAfterMs);
          this._setStatus("connecting", "Máy chủ đang khởi động lại; đang tự kết nối lại.");
          sock.close();
        } else if (msg.op === "error") {
          this._setStatus("error", msg.message);
          this.rejoinToken = "";
          this.wsIntent = null;
          if (!this.wsInitialSettled) {
            this.wsInitialSettled = true;
            this.wsInitialReject?.(new Error(msg.message));
            this.wsInitialResolve = null;
            this.wsInitialReject = null;
          }
        }
      };

      sock.onerror = () => {
        this._setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây.");
        this._scheduleWsReconnect();
      };

      sock.onclose = () => {
        this.stopWsPingLoop();
        if (this.ws === sock) {
          this.ws = null;
          if (!this.wsIntent) return;
          this._setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây.");
          this._scheduleWsReconnect();
        }
      };
  }

  private _scheduleWsReconnect() {
    if (!this.wsIntent || this.wsRetryTimer !== null) return;
    if (this.wsRetryAttempt >= 12) {
      const error = new Error(
        `Không thể kết nối Dedicated Server (${this.wsServerUrl}) sau nhiều lần thử.`
      );
      this._setStatus("error", error.message);
      this.wsIntent = null;
      if (!this.wsInitialSettled) {
        this.wsInitialSettled = true;
        this.wsInitialReject?.(error);
        this.wsInitialResolve = null;
        this.wsInitialReject = null;
      }
      return;
    }
    const baseDelay = Math.min(30_000, 1_000 * 2 ** Math.min(this.wsRetryAttempt, 5));
    const delay = Math.max(baseDelay, this.wsRetryAfterMs) + Math.floor(Math.random() * 1_000);
    this.wsRetryAttempt += 1;
    this.wsRetryAfterMs = 0;
    this._setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây.");
    this.wsRetryTimer = setTimeout(() => {
      this.wsRetryTimer = null;
      this._openWsAttempt();
    }, delay);
  }

  private _hostWebRtc(code: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;
      const peer = new Peer(hostPeerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        },
      });
      this.peer = peer;

      peer.on("open", () => {
        this.localId = hostPeerId;
        this.hostId = hostPeerId;
        settled = true;
        this._setStatus("connected", `Đang mở phòng Online [${code}] (1/${MAX_COOP_PLAYERS})`);
        resolve(code);
      });

      peer.on("connection", (conn) => {
        if (this.guestConns.size + 1 >= MAX_COOP_PLAYERS) {
          conn.on("open", () => conn.close());
          return;
        }
        conn.on("open", () => {
          this.guestConns.set(conn.peer, conn);
          this._setStatus(
            "connected",
            `Phòng [${this.roomCode}] (${this.guestConns.size + 1}/${MAX_COOP_PLAYERS} người)`
          );
          this.cb.onPeerJoined(conn.peer);
        });
        conn.on("data", (raw) => {
          const pkt = raw as NetGamePacket;
          if (!pkt || typeof pkt !== "object" || !("type" in pkt)) return;
          const sanitized: NetGamePacket =
            pkt.type === "chat_message"
              ? { ...pkt, text: maskChatProfanity(pkt.text).slice(0, 240) }
              : pkt;
          this.telemetry.recordRx(JSON.stringify(sanitized).length);
          this._emitPeerPacket(conn.peer, sanitized);
          // Relay common broadcast events from one Guest to other Guests!
          if (
            sanitized.type === "player_state" ||
            sanitized.type === "hero_fx" ||
            sanitized.type === "waypoint_unlocked" ||
            sanitized.type === "ping_beacon" ||
            sanitized.type === "chat_message"
          ) {
            for (const [otherId, otherConn] of this.guestConns) {
              if (otherId !== conn.peer && otherConn.open) {
                otherConn.send(sanitized);
              }
            }
          }
        });
        const cleanup = () => {
          if (this.guestConns.delete(conn.peer)) {
            this.peerStepState.delete(conn.peer);
            this.cb.onPeerLeft(conn.peer);
            for (const c of this.guestConns.values()) {
              if (c.open) c.send({ type: "peer_left", playerId: conn.peer } satisfies NetGamePacket);
            }
          }
        };
        conn.on("close", cleanup);
        conn.on("error", cleanup);
      });

      peer.on("error", (err) => {
        const msg =
          err.type === "unavailable-id"
            ? `Mã phòng ${code} đang có người dùng, hãy bấm Tạo Phòng lại!`
            : `Lỗi kết nối WebRTC (${err.type}).`;
        this._setStatus("error", msg);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
    });
  }

  private _joinWebRtc(code: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const guestPeerId = `${PEER_ROOM_PREFIX}g-${Math.random().toString(36).slice(2, 9)}`;
      const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;

      const peer = new Peer(guestPeerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        },
      });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect();
          const m = `Không tìm thấy phòng [${code}] hoặc mạng chặn kết nối P2P!`;
          this._setStatus("error", m);
          reject(new Error(m));
        }
      }, 12000);

      peer.on("open", (id) => {
        this.localId = id;
        this.hostId = hostPeerId;
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.hostConn = conn;

        conn.on("open", () => {
          clearTimeout(timeout);
          settled = true;
          this._setStatus("connected", `Đã vào phòng [${code}]!`);
          resolve(code);
        });

        conn.on("data", (raw) => {
          const pkt = raw as NetGamePacket;
          if (!pkt || typeof pkt !== "object" || !("type" in pkt)) return;
          const sanitized: NetGamePacket =
            pkt.type === "chat_message"
              ? { ...pkt, text: maskChatProfanity(pkt.text).slice(0, 240) }
              : pkt;
          this.telemetry.recordRx(JSON.stringify(sanitized).length);
          this._emitPeerPacket(hostPeerId, sanitized);
        });

        conn.on("close", () => {
          clearTimeout(timeout);
          if (this.status === "connected") {
            this.disconnect();
            this._setStatus("offline", "Chủ phòng đã đóng phòng Co-op.");
          }
        });

        conn.on("error", (err) => {
          clearTimeout(timeout);
          this._setStatus("error", `Lỗi đường truyền tới phòng [${code}].`);
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
      });

      peer.on("error", (err) => {
        clearTimeout(timeout);
        const m =
          err.type === "peer-unavailable"
            ? `Phòng [${code}] không tồn tại hoặc đã đóng!`
            : `Lỗi kết nối (${err.type}).`;
        this._setStatus("error", m);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
    });
  }
}
