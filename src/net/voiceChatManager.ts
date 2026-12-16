import type { CoopClient } from "./coopClient";
import type { NetGamePacket } from "./protocol";

export interface PeerVoiceStatus {
  playerId: string;
  joined: boolean;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  localMuted: boolean;
  volume: number; // 0.0 .. 2.0
  connected: boolean;
}

export interface VoiceChatCallbacks {
  onStateChange: () => void;
  onStatusToast?: (message: string, kind?: "info" | "warn") => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

/** Deterministic strict-order offer tie-breaker so exactly one peer in every pair initiates. */
export function shouldInitiateVoiceOffer(localId: string, peerId: string): boolean {
  if (!localId || !peerId || localId === peerId) return false;
  return localId < peerId;
}

/**
 * Transport-agnostic WebRTC Voice Chat Manager for 2-4 Player Co-op Rooms.
 * Uses `CoopClient` (`voice_signal` + `voice_state`) for signaling, working identically
 * across both Serverless PeerJS (`webrtc`) and Dedicated Server (`ws`) rooms.
 */
export class VoiceChatManager {
  joined = false;
  listenOnly = false;
  muted = false;
  deafened = false;
  pushToTalk = false;
  pttHeld = false;
  speaking = false;
  statusNote = "Chưa vào kênh thoại";
  lastMicError: "none" | "permission_denied" | "not_found" | "unavailable" = "none";

  private readonly coop: CoopClient;
  private readonly cb: VoiceChatCallbacks;
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private readonly pcs = new Map<string, RTCPeerConnection>();
  private readonly audioEls = new Map<string, HTMLAudioElement>();
  private readonly pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private readonly peerStates = new Map<string, PeerVoiceStatus>();

  constructor(coop: CoopClient, cb: VoiceChatCallbacks) {
    this.coop = coop;
    this.cb = cb;
  }

  get isTransmittingAllowed(): boolean {
    if (!this.joined || this.listenOnly || this.muted || this.deafened) return false;
    if (this.pushToTalk) return this.pttHeld;
    return true;
  }

  getPeerStatus(playerId: string): PeerVoiceStatus {
    return (
      this.peerStates.get(playerId) ?? {
        playerId,
        joined: false,
        muted: true,
        deafened: false,
        speaking: false,
        localMuted: false,
        volume: 1.0,
        connected: false,
      }
    );
  }

  getAllPeerStatuses(): PeerVoiceStatus[] {
    return Array.from(this.peerStates.values());
  }

  async joinVoice(knownPeerIds: string[]): Promise<boolean> {
    if (this.joined) return true;
    if (!this.coop.isConnected) {
      this.statusNote = "Hãy vào phòng Co-op [P] trước khi bật Voice Chat.";
      this.cb.onStatusToast?.(this.statusNote, "warn");
      this.cb.onStateChange();
      return false;
    }

    this.listenOnly = false;
    this.lastMicError = "none";
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch (err) {
        this.localStream = null;
        this.listenOnly = true;
        const errName = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError" || errName === "SecurityError") {
          this.lastMicError = "permission_denied";
        } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
          this.lastMicError = "not_found";
        } else {
          this.lastMicError = "unavailable";
        }
      }
    } else {
      this.listenOnly = true;
      this.lastMicError = "unavailable";
    }

    this.joined = true;
    this.muted = this.listenOnly;
    this.speaking = false;
    this._syncLocalTrackEnabled();
    this._startVoiceActivityDetector();

    if (this.listenOnly) {
      this.statusNote =
        this.lastMicError === "permission_denied"
          ? "⚠ Quyền Micro bị từ chối — đang ở chế độ Nghe (Listen-Only). Hãy bật quyền Microphone cho trang web."
          : this.lastMicError === "not_found"
            ? "🎧 Không tìm thấy Micro — đang ở chế độ Nghe (Listen-Only)"
            : "🎧 Đang nghe Voice Chat (không có quyền Mic — chế độ Nghe)";
    } else {
      this.statusNote = this.pushToTalk
        ? "🎙 Đã vào Voice Chat · Giữ [Z] để nói"
        : "🎙 Đã kết nối Voice Chat Tổ Đội";
    }
    this.cb.onStatusToast?.(
      this.statusNote,
      this.lastMicError === "permission_denied" ? "warn" : "info"
    );
    this.broadcastLocalVoiceState();

    // Only initiate WebRTC connections to peers who have ALREADY joined voice!
    // Unjoined peers will broadcast `voice_state { joined: true }` when they join,
    // preventing premature stale offers and deadlocks (BUG-V41-02).
    for (const pid of knownPeerIds) {
      if (pid && pid !== this.coop.localId) {
        const ps = this.peerStates.get(pid);
        if (ps?.joined) {
          void this._ensurePeerConnection(pid, this._shouldInitiateOffer(pid));
        }
      }
    }
    this.cb.onStateChange();
    return true;
  }

  leaveVoice(silent = false): void {
    const wasJoined = this.joined;
    this.joined = false;
    this.listenOnly = false;
    this.speaking = false;
    this.pttHeld = false;
    if (this.vadTimer !== null) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.localStream = null;
    }
    for (const peerId of Array.from(this.pcs.keys())) {
      this._closePeer(peerId);
    }
    this.pendingCandidates.clear();
    this.statusNote = "Đã rời kênh thoại";
    if (wasJoined && this.coop.isConnected) {
      this.broadcastLocalVoiceState();
      if (!silent) {
        this.cb.onStatusToast?.("🔇 Đã tắt Voice Chat.", "info");
      }
    }
    this.cb.onStateChange();
  }

  onRoomDisconnected(): void {
    this.leaveVoice(true);
    this.peerStates.clear();
    this.statusNote = "Chưa vào kênh thoại";
    this.cb.onStateChange();
  }

  toggleMute(): boolean {
    if (!this.joined) {
      return this.muted;
    }
    if (this.listenOnly) {
      this.cb.onStatusToast?.("Thiết bị chưa cấp quyền Micro — đang ở chế độ Chỉ Nghe.", "warn");
      return true;
    }
    this.muted = !this.muted;
    if (!this.muted && this.deafened) {
      this.deafened = false;
      this._syncRemoteAudioElements();
    }
    this._syncLocalTrackEnabled();
    this.broadcastLocalVoiceState();
    this.cb.onStateChange();
    return this.muted;
  }

  toggleDeafen(): boolean {
    this.deafened = !this.deafened;
    if (this.deafened) {
      this.speaking = false;
    }
    this._syncLocalTrackEnabled();
    this._syncRemoteAudioElements();
    if (this.joined) {
      this.broadcastLocalVoiceState();
    }
    this.cb.onStateChange();
    return this.deafened;
  }

  setPushToTalkMode(enabled: boolean): void {
    this.pushToTalk = enabled;
    this.pttHeld = false;
    this._syncLocalTrackEnabled();
    if (this.joined) {
      this.statusNote = enabled
        ? "🎙 Push-to-Talk BẬT · Giữ phím [Z] để nói"
        : this.listenOnly
          ? "🎧 Chế độ Chỉ Nghe"
          : "🎙 Đã kết nối Voice Chat Tổ Đội (Tự động thu âm)";
      this.broadcastLocalVoiceState();
    }
    this.cb.onStateChange();
  }

  setPushToTalkHeld(held: boolean): void {
    if (!this.joined || !this.pushToTalk) return;
    if (this.pttHeld === held) return;
    this.pttHeld = held;
    this._syncLocalTrackEnabled();
    if (!held && this.speaking) {
      this.speaking = false;
    }
    this.broadcastLocalVoiceState();
    this.cb.onStateChange();
  }

  setPeerLocalMute(playerId: string, localMuted: boolean): void {
    const cur = this.getPeerStatus(playerId);
    cur.localMuted = localMuted;
    this.peerStates.set(playerId, cur);
    this._syncRemoteAudioElements();
    this.cb.onStateChange();
  }

  setPeerVolume(playerId: string, volume: number): void {
    const cur = this.getPeerStatus(playerId);
    cur.volume = Math.max(0, Math.min(2, volume));
    this.peerStates.set(playerId, cur);
    this._syncRemoteAudioElements();
    this.cb.onStateChange();
  }

  onPeerJoined(peerId: string): void {
    if (!peerId || peerId === this.coop.localId) return;
    if (this.joined) {
      this.broadcastLocalVoiceState();
    }
  }

  onPeerLeft(peerId: string): void {
    this._closePeer(peerId);
    this.peerStates.delete(peerId);
    this.pendingCandidates.delete(peerId);
    this.cb.onStateChange();
  }

  handleVoiceStatePacket(pkt: Extract<NetGamePacket, { type: "voice_state" }>): void {
    if (!pkt.playerId || pkt.playerId === this.coop.localId) return;
    const prev = this.getPeerStatus(pkt.playerId);
    const updated: PeerVoiceStatus = {
      ...prev,
      joined: pkt.joined,
      muted: pkt.muted,
      deafened: pkt.deafened,
      speaking: pkt.joined && !pkt.muted ? pkt.speaking : false,
    };
    this.peerStates.set(pkt.playerId, updated);

    if (!pkt.joined) {
      this._closePeer(pkt.playerId);
    } else if (this.joined) {
      if (!prev.joined) {
        // Ensure a late-joining peer or peer who joined room afterward receives our voice_state
        this.broadcastLocalVoiceState();
      }
      const shouldInitiate = this._shouldInitiateOffer(pkt.playerId);
      const existingPc = this.pcs.get(pkt.playerId);
      if (!existingPc) {
        void this._ensurePeerConnection(pkt.playerId, shouldInitiate);
      } else if (
        shouldInitiate &&
        (existingPc.connectionState === "failed" ||
          existingPc.connectionState === "disconnected" ||
          existingPc.connectionState === "closed")
      ) {
        this._closePeer(pkt.playerId);
        void this._ensurePeerConnection(pkt.playerId, true);
      }
    }
    this.cb.onStateChange();
  }

  async handleVoiceSignalPacket(
    fromId: string,
    pkt: Extract<NetGamePacket, { type: "voice_signal" }>
  ): Promise<void> {
    const peerId = pkt.fromId || fromId;
    if (!peerId || peerId === this.coop.localId) return;
    if (pkt.targetId && pkt.targetId !== this.coop.localId) return;
    if (!this.joined || typeof RTCPeerConnection === "undefined") return;

    const sig = pkt.signal;
    if (sig.kind === "offer" && sig.sdp) {
      const existing = this.pcs.get(peerId);
      if (existing && existing.signalingState !== "stable") {
        // Perfect negotiation tie-breaker: impolite (smaller ID) ignores glare offer; polite rolls back.
        if (this._shouldInitiateOffer(peerId)) {
          return;
        }
        try {
          await existing.setLocalDescription({ type: "rollback" } as RTCSessionDescriptionInit);
        } catch {
          this._closePeer(peerId);
        }
      }
      const pc = await this._ensurePeerConnection(peerId, false);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        await this._flushPendingCandidates(peerId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.coop.send(
          {
            type: "voice_signal",
            fromId: this.coop.localId,
            targetId: peerId,
            signal: {
              kind: "answer",
              sdp: { type: "answer", sdp: answer.sdp },
            },
          },
          peerId
        );
      } catch {
        // Ignore transient WebRTC glare
      }
    } else if (sig.kind === "answer" && sig.sdp) {
      const pc = this.pcs.get(peerId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        await this._flushPendingCandidates(peerId, pc);
      } catch {
        // Ignore duplicate answer
      }
    } else if (sig.kind === "ice" && sig.candidate) {
      const pc = this.pcs.get(peerId);
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
        } catch {
          // Ignore stale ICE candidate
        }
      } else {
        const list = this.pendingCandidates.get(peerId) ?? [];
        list.push(sig.candidate);
        this.pendingCandidates.set(peerId, list);
      }
    }
  }

  broadcastLocalVoiceState(): void {
    if (!this.coop.isConnected) return;
    const effectiveMuted = !this.isTransmittingAllowed;
    this.coop.send({
      type: "voice_state",
      playerId: this.coop.localId,
      joined: this.joined,
      muted: effectiveMuted,
      deafened: this.deafened,
      speaking: this.joined && !effectiveMuted && this.speaking,
    });
  }

  private _shouldInitiateOffer(peerId: string): boolean {
    return shouldInitiateVoiceOffer(this.coop.localId, peerId);
  }

  private async _ensurePeerConnection(
    peerId: string,
    initiateOffer: boolean
  ): Promise<RTCPeerConnection | null> {
    if (typeof RTCPeerConnection === "undefined") return null;
    const existing = this.pcs.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    this.pcs.set(peerId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      try {
        pc.addTransceiver("audio", { direction: "recvonly" });
      } catch {
        // Older engines fallback
      }
    }

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !this.coop.isConnected) return;
      const json = ev.candidate.toJSON();
      this.coop.send(
        {
          type: "voice_signal",
          fromId: this.coop.localId,
          targetId: peerId,
          signal: {
            kind: "ice",
            candidate: {
              candidate: json.candidate,
              sdpMid: json.sdpMid ?? null,
              sdpMLineIndex: json.sdpMLineIndex ?? null,
              usernameFragment: json.usernameFragment ?? null,
            },
          },
        },
        peerId
      );
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      this._attachRemoteStream(peerId, stream);
    };

    pc.onconnectionstatechange = () => {
      const st = this.getPeerStatus(peerId);
      st.connected = pc.connectionState === "connected";
      this.peerStates.set(peerId, st);
      this.cb.onStateChange();
    };

    if (initiateOffer) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.coop.send(
          {
            type: "voice_signal",
            fromId: this.coop.localId,
            targetId: peerId,
            signal: {
              kind: "offer",
              sdp: { type: "offer", sdp: offer.sdp },
            },
          },
          peerId
        );
      } catch {
        // Ignore offer failure if peer left mid-handshake
      }
    }

    return pc;
  }

  private async _flushPendingCandidates(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const queued = this.pendingCandidates.get(peerId);
    if (!queued?.length) return;
    this.pendingCandidates.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore invalid candidate
      }
    }
  }

  private _attachRemoteStream(peerId: string, stream: MediaStream): void {
    if (typeof document === "undefined") return;
    let audio = this.audioEls.get(peerId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "true");
      this.audioEls.set(peerId, audio);
    }
    audio.srcObject = stream;
    const st = this.getPeerStatus(peerId);
    st.connected = true;
    st.joined = true;
    this.peerStates.set(peerId, st);
    this._syncRemoteAudioElements();
    void audio.play().catch(() => {});
    this.cb.onStateChange();
  }

  private _syncRemoteAudioElements(): void {
    for (const [peerId, audio] of this.audioEls.entries()) {
      const st = this.getPeerStatus(peerId);
      audio.muted = this.deafened || st.localMuted;
      audio.volume = Math.max(0, Math.min(1, st.volume));
    }
  }

  private _syncLocalTrackEnabled(): void {
    if (!this.localStream) return;
    const allow = this.isTransmittingAllowed;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = allow;
    }
  }

  private _startVoiceActivityDetector(): void {
    if (this.vadTimer !== null) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (!this.localStream || typeof AudioContext === "undefined") return;
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(this.localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;
      const buf = new Uint8Array(analyser.frequencyBinCount);
      this.vadTimer = setInterval(() => {
        if (!this.analyser || !this.isTransmittingAllowed) {
          if (this.speaking) {
            this.speaking = false;
            this.broadcastLocalVoiceState();
            this.cb.onStateChange();
          }
          return;
        }
        this.analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i]! - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / buf.length);
        const nextSpeaking = rms > 0.032;
        if (nextSpeaking !== this.speaking) {
          this.speaking = nextSpeaking;
          this.broadcastLocalVoiceState();
          this.cb.onStateChange();
        }
      }, 140);
    } catch {
      // AudioContext blocked or unsupported in headless environment
    }
  }

  private _closePeer(peerId: string): void {
    const pc = this.pcs.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      this.pcs.delete(peerId);
    }
    const audio = this.audioEls.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      this.audioEls.delete(peerId);
    }
  }
}
