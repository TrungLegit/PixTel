import { getClassDef } from "../data/classes";
import {
  MAX_COOP_PLAYERS,
  normalizeRoomCode,
  type CoopActivityKind,
  type CoopEmoteId,
  type CoopPingKind,
  type CoopTransportMode,
} from "../net/protocol";
import {
  COOP_ACTIVITY_CATALOG,
  COOP_EMOTES,
  COOP_PING_DEFS,
} from "../systems/coopActivities";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, MAX_PLAYER_NAME_LENGTH, sanitizePlayerName } from "../utils/playerName";
import { rollRandomHeroName } from "../utils/randomHeroNames";
import { escapeHtml } from "./pixelUiKit";
import type { PixTelOpenWorldGame } from "../game";

const NAME_STORAGE_KEY = "pixtel_coop_nickname_v1";

/**
 * Resolves local/offline name collisions inside a Co-op room by appending a short
 * deterministic `#<4-char>` account suffix only when another member already uses that name.
 */
export function disambiguateCoopDisplayName(
  baseName: string,
  accountId: string | undefined,
  existingNames: Iterable<string>
): string {
  const clean = baseName.normalize("NFC").trim().slice(0, MAX_PLAYER_NAME_LENGTH) || DEFAULT_HERO_NAME;
  const normalizedTarget = clean.toLowerCase();
  let hasCollision = false;
  for (const name of existingNames) {
    if (name && name.normalize("NFC").trim().toLowerCase() === normalizedTarget) {
      hasCollision = true;
      break;
    }
  }
  if (!hasCollision) return clean;
  const suffixRaw = (accountId ?? "HERO").replace(/[^A-Za-z0-9]/g, "").slice(-4).toUpperCase() || "HERO";
  return `${clean}#${suffixRaw}`;
}

/**
 * Phase 2 + v4.1 Co-op Multiplayer Modal (`[P]`):
 * - 2–4 Player Online Co-op via 6-character Room Code (`webrtc` PeerJS & `ws` Dedicated Server)
 * - Integrated WebRTC Voice Chat (`[Z]` Push-to-Talk / Mic / Deafen / Per-Peer Volume)
 * - Tactical Pings (`[T]`) & Synced Emotes (`[Y]`)
 * - 6 Party-Scaled Co-op Gameplay Mechanics (`N = 1..4`) & Anti-Dupe Loot Sharing (`[I]`)
 */
export class CoopModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private joinCodeDraft = "";
  private busy = false;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-coop")!;
    this.bodyEl = document.getElementById("coop-body")!;

    try {
      const savedName = localStorage.getItem(NAME_STORAGE_KEY);
      if (savedName !== null) {
        const clean = sanitizePlayerName(savedName, DEFAULT_HERO_NAME);
        if (clean !== savedName) {
          localStorage.setItem(NAME_STORAGE_KEY, clean);
        }
        this.game.coop.playerName = clean;
      }
    } catch {
      // ignore storage errors
    }

    document.getElementById("btn-close-coop")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.closeCoopModal();
    });
  }

  setDraftCode(code: string) {
    this.joinCodeDraft = normalizeRoomCode(code);
  }

  show(prefillCode?: string) {
    if (prefillCode) this.joinCodeDraft = normalizeRoomCode(prefillCode);
    this.root.classList.remove("hidden");
    this.render();
  }

  hide() {
    this.root.classList.add("hidden");
  }

  render() {
    if (this.root.classList.contains("hidden")) return;
    const coop = this.game.coop;

    if (coop.isConnected) {
      this._renderConnectedRoom();
    } else {
      this._renderLobbySetup();
    }
  }

  private _saveNickname(name: string) {
    if (this.game.isCharacterNameLocked()) {
      const lockedName = this.game.player?.name || this.game.pendingPlayerName;
      if (lockedName) this.game.coop.playerName = lockedName;
      return;
    }
    const clean = sanitizePlayerName(name, DEFAULT_HERO_NAME);
    this.game.coop.playerName = clean;
    try {
      localStorage.setItem(NAME_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
  }

  private _renderActivitiesSection(partySize: number): string {
    const act = this.game.coopActivities.state;
    const activeBanner = act
      ? `
        <div class="coop-active-challenge">
          <div>
            <b>${escapeHtml(act.title)}</b> · <span style="color:#70f0b4">${act.progress}/${act.targetProgress}</span> · ⏱ ${Math.ceil(act.timeLeft)}s
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px">${escapeHtml(act.objectiveText)}</div>
          </div>
          <button id="btn-coop-act-cancel" class="px-btn sm warn">✕ DỪNG</button>
        </div>
      `
      : "";

    const cards = COOP_ACTIVITY_CATALOG.map(
      (item) => `
        <button type="button" class="coop-activity-card" data-start-activity="${item.kind}">
          <div class="coop-act-hdr"><span>${item.icon}</span> <b>${escapeHtml(item.title)}</b></div>
          <div class="coop-act-desc">${escapeHtml(item.shortDesc)}</div>
          <div class="coop-act-scale">Tự động co giãn: <b>${partySize} Người</b></div>
        </button>
      `
    ).join("");

    return `
      <div class="section-hdr">🧩 CƠ CHẾ PHỐI HỢP TỔ ĐỘI (TỰ CÂN CHỈNH ${partySize} NGƯỜI)</div>
      ${activeBanner}
      <div class="coop-activity-grid">${cards}</div>
    `;
  }

  private _bindActivityButtons() {
    this.bodyEl.querySelector("#btn-coop-act-cancel")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.cancelCoopActivity();
      this.render();
    });
    this.bodyEl.querySelectorAll<HTMLElement>("[data-start-activity]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.startActivity as CoopActivityKind;
        if (!this.game.running) {
          this.game.startNewGame(this.game.player.classId, false);
        }
        if (this.game.startCoopActivity(kind)) {
          this.game.closeCoopModal();
        }
      });
    });
  }

  private _renderLobbySetup() {
    const coop = this.game.coop;
    const isNameLocked = this.game.isCharacterNameLocked();
    const lockedDisplayName =
      isNameLocked && this.game.player?.name ? this.game.player.name : coop.playerName;
    if (isNameLocked && lockedDisplayName) {
      coop.playerName = lockedDisplayName;
    }
    const statusHtml =
      coop.status === "connecting"
        ? `<div class="coop-status-banner connecting">⏳ ${escapeHtml(coop.statusDetail || "Đang kết nối...")}</div>`
        : coop.status === "error"
          ? `<div class="coop-status-banner error">⚠ ${escapeHtml(coop.statusDetail)}</div>`
          : "";

    this.bodyEl.innerHTML = `
      ${statusHtml}
      <div class="tut-hero-callout">
        <div>
          <div class="tut-callout-title">🤝 TỔ ĐỘI CO-OP THẾ GIỚI MỞ (TỐI ĐA ${MAX_COOP_PLAYERS} NGƯỜI CHƠI)</div>
          <div class="tut-callout-sub">
            Hỗ trợ <b>Voice Chat thời gian thực [Z]</b>, <b>6 Tín hiệu Ping [T]</b>, <b>Biểu cảm Emote [Y]</b>, <b>Thả Quà Chia Sẻ Trang Bị/Thuốc [I]</b>, và <b>6 Thử Thách Tổ Đội</b> tự điều chỉnh theo số người chơi!
          </div>
        </div>
      </div>

      <div class="coop-form-row">
        <div class="coop-field">
          <label>Biệt danh hiển thị trên đầu nhân vật${isNameLocked ? " (Đã khóa — đổi bằng Vé Đổi Tên)" : ""}:</label>
          <div class="coop-join-row">
            <input id="coop-inp-name" class="px-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" value="${escapeHtml(lockedDisplayName)}" ${isNameLocked ? 'readonly aria-readonly="true" style="opacity:0.85"' : ""} placeholder="Nhập tên của bạn..." />
            ${isNameLocked ? "" : '<button id="btn-coop-random-name" class="px-btn sm" type="button" title="Đặt tên ngẫu nhiên">🎲 NGẪU NHIÊN</button>'}
          </div>
        </div>
        <div class="coop-field">
          <label>Phương thức kết nối mạng:</label>
          <div class="coop-mode-tabs">
            <button class="px-btn sm ${coop.mode === "webrtc" ? "active primary" : ""}" data-coop-mode="webrtc">
              🌐 Online Trực Tiếp (Web / Mobile P2P)
            </button>
            <button class="px-btn sm ${coop.mode === "ws" ? "active primary" : ""}" data-coop-mode="ws">
              🖥 Dedicated Server (WebSocket)
            </button>
          </div>
        </div>
      </div>

      ${
        coop.mode === "ws"
          ? `
          <div class="coop-field">
            <label>Địa chỉ WebSocket Server (Chạy <code>npm run server</code> hoặc URL Cloud Server):</label>
            <input id="coop-inp-ws" class="px-input" type="text" value="${escapeHtml(coop.wsServerUrl)}" placeholder="ws://127.0.0.1:8787 hoặc wss://..." />
          </div>
        `
          : `
          <div class="tut-note-strip">
            💡 <b>Chế độ Online Trực Tiếp (WebRTC):</b> Hoạt động ngay trên link web chính thức không cần cài đặt Server! Tạo phòng lấy <b>Mã 6 Ký Tự</b> (hoặc gửi Link Mời) cho bạn bè trên điện thoại/PC vào chung ngay.
          </div>
        `
      }

      <div class="coop-split-cards">
        <div class="coop-action-card" style="border-color:#44ee88">
          <div class="coop-card-title" style="color:#44ee88">🌟 TẠO PHÒNG CO-OP MỚI (HOST)</div>
          <p>Mở phòng Co-op trên thế giới hiện tại của bạn (giữ nguyên tiến độ Trụ Sắc Màu &amp; Boss). Bạn bè dùng Mã Phòng để tham gia ngay!</p>
          <button id="btn-coop-host" class="px-btn good big" ${this.busy ? "disabled" : ""}>
            ${this.busy ? "⏳ ĐANG KHỞI TẠO..." : "➕ TẠO PHÒNG & LẤY MÃ"}
          </button>
        </div>

        <div class="coop-action-card" style="border-color:#5ef2ff">
          <div class="coop-card-title" style="color:#5ef2ff">🚀 THAM GIA PHÒNG BẠN BÈ (GUEST)</div>
          <p>Nhập <b>Mã Phòng 6 ký tự</b> do Chủ phòng gửi để đồng bộ vào thế giới của đội:</p>
          <div class="coop-join-row">
            <input id="coop-inp-code" class="px-input code-input" type="text" maxlength="8" value="${escapeHtml(this.joinCodeDraft)}" placeholder="VD: PX84K9" />
            <button id="btn-coop-join" class="px-btn primary big" ${this.busy ? "disabled" : ""}>
              VÀO PHÒNG
            </button>
          </div>
        </div>
      </div>

      ${this.game.running ? this._renderActivitiesSection(1) : ""}
    `;

    const nameInp = this.bodyEl.querySelector("#coop-inp-name") as HTMLInputElement | null;
    const wsInp = this.bodyEl.querySelector("#coop-inp-ws") as HTMLInputElement | null;
    const codeInp = this.bodyEl.querySelector("#coop-inp-code") as HTMLInputElement | null;

    this.bodyEl.querySelector("#btn-coop-random-name")?.addEventListener("click", () => {
      if (this.game.isCharacterNameLocked()) return;
      sfx.unlock();
      sfx.playUiClick();
      const roll = rollRandomHeroName(nameInp?.value ?? coop.playerName);
      if (nameInp) nameInp.value = roll.name;
      this._saveNickname(roll.name);
      this.game.pendingPlayerName = roll.name;
      if (this.game.running) {
        this.game.player.name = roll.name;
      }
    });

    this.bodyEl.querySelectorAll("[data-coop-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        if (nameInp) this._saveNickname(nameInp.value);
        if (codeInp) this.joinCodeDraft = normalizeRoomCode(codeInp.value);
        this.game.coop.mode = (btn as HTMLElement).dataset.coopMode as CoopTransportMode;
        this.render();
      });
    });

    this.bodyEl.querySelector("#btn-coop-host")?.addEventListener("click", async () => {
      if (this.busy) return;
      sfx.playUiClick();
      if (nameInp) this._saveNickname(nameInp.value);
      if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
      const wasAtTitle = !this.game.running;
      this.busy = true;
      this.render();
      try {
        if (wasAtTitle) {
          this.game.startNewGame(this.game.player.classId, false);
          this.game.coopReturnModal = null;
          this.game.setModal("coop");
        }
        await this.game.hostCoopSession();
      } catch {
        if (wasAtTitle) this.game.setModal("coop");
      } finally {
        this.busy = false;
        this.render();
      }
    });

    this.bodyEl.querySelector("#btn-coop-join")?.addEventListener("click", async () => {
      if (this.busy) return;
      sfx.playUiClick();
      if (nameInp) this._saveNickname(nameInp.value);
      if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
      const rawCode = codeInp?.value ?? this.joinCodeDraft;
      this.joinCodeDraft = normalizeRoomCode(rawCode);
      const wasAtTitle = !this.game.running;
      this.busy = true;
      this.render();
      try {
        if (wasAtTitle) {
          this.game.startNewGame(this.game.player.classId, false);
          this.game.coopReturnModal = null;
          this.game.setModal("coop");
        }
        await this.game.joinCoopSession(this.joinCodeDraft);
        if (wasAtTitle) {
          this.game.setModal(null);
        }
      } catch {
        if (wasAtTitle) this.game.setModal("coop");
      } finally {
        this.busy = false;
        this.render();
      }
    });

    this._bindActivityButtons();
  }

  private _renderConnectedRoom() {
    const coop = this.game.coop;
    const vc = this.game.voiceChat;
    const p = this.game.player;
    const myCls = getClassDef(p.classId);
    const remotes = Array.from(this.game.remotePlayers.values());
    const totalCount = 1 + remotes.length;
    const inviteUrl = coop.getInviteUrl();
    const myDisplayName = disambiguateCoopDisplayName(
      coop.playerName,
      this.game.activeAccountId ?? coop.localId,
      remotes.map((rp) => rp.snap.name)
    );

    const myVoiceBadge = !vc.joined
      ? `<span class="coop-voice-pill off">Thoại: TẮT</span>`
      : vc.deafened
        ? `<span class="coop-voice-pill muted">🎧 Đã tắt loa</span>`
        : !vc.isTransmittingAllowed
          ? `<span class="coop-voice-pill muted">🔇 Mic tắt${vc.pushToTalk ? " · Giữ [Z]" : ""}</span>`
          : vc.speaking
            ? `<span class="coop-voice-pill speaking">🗣 Đang nói</span>`
            : `<span class="coop-voice-pill on">🎙 Sẵn sàng</span>`;

    const memberRows = [
      `
        <div class="coop-member-card me">
          <div class="coop-member-left">
            <span class="coop-role-pill ${coop.isHost ? "host" : "guest"}">${coop.isHost ? "👑 CHỦ PHÒNG" : "★ BẠN"}</span>
            <b style="color:${myCls.accent}">${escapeHtml(myDisplayName)}</b>
            <span style="color:#9ba7c7;font-size:12px">${myCls.vnName} · LV.${p.level}</span>
            ${myVoiceBadge}
          </div>
          <div style="font-size:12px;color:#44ee88">HP ${Math.ceil(p.hp)}/${p.maxHp}</div>
        </div>
      `,
      ...remotes.map((rp) => {
        const rCls = getClassDef(rp.snap.classId);
        const remoteDisplay = disambiguateCoopDisplayName(
          rp.snap.name,
          rp.snap.id,
          [coop.playerName, ...remotes.filter((other) => other.snap.id !== rp.snap.id).map((o) => o.snap.name)]
        );
        const pst = vc.getPeerStatus(rp.snap.id);
        const peerVoiceBadge = !pst.joined
          ? `<span class="coop-voice-pill off">Chưa vào thoại</span>`
          : pst.speaking
            ? `<span class="coop-voice-pill speaking">🗣 Đang nói</span>`
            : pst.muted
              ? `<span class="coop-voice-pill muted">🔇 Tắt mic</span>`
              : `<span class="coop-voice-pill on">🎙 Đang nghe</span>`;
        return `
          <div class="coop-member-card">
            <div class="coop-member-left">
              <span class="coop-role-pill ${rp.snap.isHost ? "host" : "guest"}">${rp.snap.isHost ? "👑 HOST" : "ĐỒNG ĐỘI"}</span>
              <b style="color:${rCls.accent}">${escapeHtml(remoteDisplay)}</b>
              <span style="color:#9ba7c7;font-size:12px">${rCls.vnName} · LV.${rp.snap.level}</span>
              ${peerVoiceBadge}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${
                pst.joined
                  ? `
                    <button class="px-btn sm ${pst.localMuted ? "warn" : ""}" data-peer-mute="${escapeHtml(rp.snap.id)}" title="Tắt/Bật tiếng người này">${pst.localMuted ? "🔇" : "🔊"}</button>
                    <input type="range" min="0" max="100" value="${Math.round(pst.volume * 100)}" data-peer-vol="${escapeHtml(rp.snap.id)}" style="width:62px" title="Âm lượng đồng đội" />
                  `
                  : ""
              }
              <span style="font-size:12px;color:#44ee88">HP ${Math.ceil(rp.snap.hp)}/${rp.snap.maxHp}</span>
              <button class="px-btn sm primary" data-tp-peer="${escapeHtml(rp.snap.id)}">⚡ DỊCH CHUYỂN TỚI</button>
            </div>
          </div>
        `;
      }),
    ].join("");

    const pingStrip = COOP_PING_DEFS.map(
      (pg) =>
        `<button type="button" class="px-btn sm" data-coop-ping="${pg.kind}" style="border-color:${pg.color};color:${pg.color}">${pg.icon} ${pg.shortLabel}</button>`
    ).join("");

    const emoteStrip = COOP_EMOTES.map(
      (em) =>
        `<button type="button" class="px-btn sm" data-coop-emote="${em.id}">${em.icon} ${em.label}</button>`
    ).join("");

    this.bodyEl.innerHTML = `
      <div class="coop-room-banner">
        <div>
          <div style="font-size:12px;color:#98a6cc">MÃ PHÒNG ĐANG HOẠT ĐỘNG (${coop.mode === "webrtc" ? "ONLINE WEBRTC P2P" : "DEDICATED WS"})</div>
          <div class="coop-room-code-big">${escapeHtml(coop.roomCode)}</div>
        </div>
        <div class="coop-share-btns">
          <button id="btn-copy-code" class="px-btn sm good">📋 COPY MÃ PHÒNG</button>
          <button id="btn-share-link" class="px-btn sm primary">🔗 CHIA SẺ LINK MỜI</button>
          <button id="btn-coop-ping" class="px-btn sm" style="border-color:#ffe066;color:#ffe066">📍 TẬP HỢP [T]</button>
          <button id="btn-coop-leave" class="px-btn sm warn">🚪 RỜI PHÒNG</button>
        </div>
      </div>

      <div class="coop-invite-url-box">
        <span>Link vào nhanh cho điện thoại/PC:</span>
        <code>${escapeHtml(inviteUrl)}</code>
      </div>

      <div class="coop-voice-bar">
        <div class="coop-voice-info">
          <b>🎙 VOICE CHAT TỔ ĐỘI:</b>
          <span>${escapeHtml(vc.statusNote)}</span>
        </div>
        <div class="coop-voice-controls">
          ${
            !vc.joined
              ? `<button id="btn-voice-join" class="px-btn sm good">🎙 THAM GIA THOẠI [Z]</button>`
              : `
                <button id="btn-voice-mute" class="px-btn sm ${vc.muted ? "warn" : "good"}">${vc.muted ? "🔇 BẬT MIC" : "🎙 TẮT MIC"}</button>
                <button id="btn-voice-deafen" class="px-btn sm ${vc.deafened ? "warn" : ""}">${vc.deafened ? "🔈 BẬT LOA" : "🎧 TẮT LOA"}</button>
                <label class="coop-ptt-toggle" title="Giữ phím [Z] trong trận để mở Mic">
                  <input type="checkbox" id="chk-voice-ptt" ${vc.pushToTalk ? "checked" : ""} />
                  <span>Giữ [Z] nói</span>
                </label>
                <button id="btn-voice-leave" class="px-btn sm warn">✕ RỜI THOẠI</button>
              `
          }
        </div>
      </div>

      <div class="coop-comm-strips">
        <div><span class="coop-strip-lbl">📍 PING NHANH [T]:</span> ${pingStrip}</div>
        <div><span class="coop-strip-lbl">😊 BIỂU CẢM [Y]:</span> ${emoteStrip}</div>
      </div>

      <div class="section-hdr">👥 THÀNH VIÊN TRONG TỔ ĐỘI (${totalCount}/${MAX_COOP_PLAYERS})</div>
      <div class="coop-member-list">${memberRows}</div>

      ${this._renderActivitiesSection(Math.max(1, totalCount))}

      <div class="tut-note-strip">
        🎁 <b>Chia Sẻ Trang Bị &amp; Thuốc:</b> Mở Túi Đồ <b>[I]</b> → chọn bất kỳ Bình Thuốc, Vũ Khí, Giáp, Nguyên Liệu → bấm <b>🎁 THẢ CHO ĐỘI</b> để quăng túi quà phát sáng xuống đất cho đồng đội nhặt <b>[F]</b>!
      </div>
    `;

    this.bodyEl.querySelector("#btn-copy-code")?.addEventListener("click", async () => {
      sfx.playUiClick();
      try {
        await navigator.clipboard.writeText(coop.roomCode);
        this.game.uiToast(`Đã sao chép Mã Phòng: ${coop.roomCode}!`, "good");
      } catch {
        this.game.uiToast(`Mã phòng của bạn là: ${coop.roomCode}`, "info");
      }
    });

    this.bodyEl.querySelector("#btn-share-link")?.addEventListener("click", async () => {
      sfx.playUiClick();
      const shareData = {
        title: `Tổ đội PIXTEL Co-op — Phòng ${coop.roomCode}`,
        text: `Vào tổ đội Co-op PIXTEL 16-bit cùng mình! Mã phòng: ${coop.roomCode}`,
        url: inviteUrl,
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          return;
        }
      } catch {
        // Fallback to clipboard
      }
      try {
        await navigator.clipboard.writeText(inviteUrl);
        this.game.uiToast("Đã sao chép Link Mời Co-op! Gửi qua Zalo/Messenger/Discord cho bạn bè nhé!", "epic");
      } catch {
        this.game.uiToast(`Link mời: ${inviteUrl}`, "info");
      }
    });

    this.bodyEl.querySelector("#btn-coop-ping")?.addEventListener("click", () => {
      this.game.sendCoopPing("Tập hợp tại vị trí của tôi!", "gather");
      this.game.closeCoopModal();
    });

    this.bodyEl.querySelector("#btn-coop-leave")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.leaveCoopSession();
      this.render();
    });

    this.bodyEl.querySelector("#btn-voice-join")?.addEventListener("click", async () => {
      sfx.playUiClick();
      await vc.joinVoice(remotes.map((r) => r.snap.id));
      this.render();
    });

    this.bodyEl.querySelector("#btn-voice-leave")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.leaveVoice();
      this.render();
    });

    this.bodyEl.querySelector("#btn-voice-mute")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.toggleMute();
      this.render();
    });

    this.bodyEl.querySelector("#btn-voice-deafen")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.toggleDeafen();
      this.render();
    });

    this.bodyEl.querySelector<HTMLInputElement>("#chk-voice-ptt")?.addEventListener("change", (ev) => {
      sfx.playUiClick();
      vc.setPushToTalkMode((ev.currentTarget as HTMLInputElement).checked);
      this.render();
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-peer-mute]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const pid = btn.dataset.peerMute!;
        vc.setPeerLocalMute(pid, !vc.getPeerStatus(pid).localMuted);
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>("[data-peer-vol]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const pid = inp.dataset.peerVol!;
        vc.setPeerVolume(pid, Number(inp.value) / 100);
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-coop-ping]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.dataset.coopPing as CoopPingKind;
        this.game.sendCoopPing(undefined, kind);
        this.game.closeCoopModal();
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-coop-emote]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.coopEmote as CoopEmoteId;
        this.game.sendCoopEmote(id);
        this.game.closeCoopModal();
      });
    });

    this.bodyEl.querySelectorAll("[data-tp-peer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const peerId = (btn as HTMLElement).dataset.tpPeer!;
        this.game.teleportToCoopPeer(peerId);
        this.game.closeCoopModal();
      });
    });

    this._bindActivityButtons();
  }
}
