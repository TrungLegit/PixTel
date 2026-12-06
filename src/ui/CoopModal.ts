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
import {
  DIFFICULTY_DEFS,
  DIFFICULTY_ORDER,
  DUNGEON_DEFS,
  DUNGEON_ORDER,
  KHO_GA_SHISA_DEF,
  TRADING_LOBBY_TIER_LIST,
  canEnterTradingLobby,
  canPartyEnterDungeon,
  computeFriendExpBonus,
  countFriendsInRoom,
  getDungeonEnemyRoomCount,
  getHardcoreCarryWarning,
  shouldSuggestHardcoreCarry,
  type DifficultyId,
  type DungeonId,
  type TradingLobbyTierId,
} from "../systems/dungeonRooms";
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

function formatMicErrorVi(errCode: string | null): string {
  if (!errCode) return "";
  switch (errCode) {
    case "permission_denied":
      return "Trình duyệt chặn quyền Micro — vào Cài đặt trang web để cấp quyền Mic hoặc tiếp tục Nghe (Listen-only).";
    case "not_found":
      return "Không tìm thấy thiết bị Micro trên máy/điện thoại — đang ở chế độ chỉ nghe.";
    case "unavailable":
      return "WebRTC / Micro không khả dụng trên trình duyệt hoặc kết nối hiện tại.";
    default:
      return `Lỗi thoại (${errCode}) — bạn vẫn có thể nghe đồng đội bình thường.`;
  }
}

/**
 * Phase 2 + v4.1 + Wave 2b Co-op & Dungeon Quest Modal (`[P]`):
 * - 2–4 Player Online Co-op via 6-character Room Code (`webrtc` PeerJS & `ws` Dedicated Server)
 * - Integrated WebRTC Voice Chat (`[Z]` Push-to-Talk / Mic / Deafen / Per-Peer Volume + Mic error surface)
 * - Tactical Pings (`[T]`) & Synced Emotes (`[Y]`)
 * - Dungeon Quest Party & Lobby Builder (5 Dungeons incl. Desert Temple 3..7 procedural rooms, Hardcore 1-Life Carry, Level-Lock)
 * - Friend EXP Bonus (+3%/friend, max +30%) & Separate Level-Gated Trading Lobbies (Lv1+, Lv12+, Lv22+)
 * - `lastRenderSig` structural caching so `10Hz` ticks never destroy `<input>` / `<select>` / focus / scroll!
 */
export class CoopModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private joinCodeDraft = "";
  private friendIdDraft = "";
  private busy = false;
  private lastRenderSig = "";
  private draftDungeonId: DungeonId;
  private draftDifficulty: DifficultyId;
  private draftHardcore: boolean;
  private lastSyncedGameCfgSig = "";

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-coop")!;
    this.bodyEl = document.getElementById("coop-body")!;
    this.draftDungeonId = game.dungeonConfig?.dungeonId ?? "pixel_outskirts_crypt";
    this.draftDifficulty = game.dungeonConfig?.difficulty ?? "easy";
    this.draftHardcore = Boolean(game.dungeonConfig?.hardcore);
    this.lastSyncedGameCfgSig = `${this.draftDungeonId}:${this.draftDifficulty}:${this.draftHardcore ? 1 : 0}`;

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
    this._syncDraftFromGame(true);
    this.lastRenderSig = "";
    this.root.classList.remove("hidden");
    this.render(true);
  }

  hide() {
    this.lastRenderSig = "";
    this.root.classList.add("hidden");
  }

  private _syncDraftFromGame(force = false) {
    const cfg = this.game.dungeonConfig;
    if (!cfg) return;
    const cfgSig = `${cfg.dungeonId}:${cfg.difficulty}:${cfg.hardcore ? 1 : 0}`;
    if (force || cfgSig !== this.lastSyncedGameCfgSig) {
      this.draftDungeonId = cfg.dungeonId;
      this.draftDifficulty = cfg.difficulty;
      this.draftHardcore = Boolean(cfg.hardcore);
      this.lastSyncedGameCfgSig = cfgSig;
    }
  }

  private _hasFocusedControl(): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (!active || !this.bodyEl.contains(active)) return false;
    const tag = active.tagName;
    return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  }

  private _computeRenderSignature(): string {
    const coop = this.game.coop;
    const vc = this.game.voiceChat;
    const p = this.game.player;
    const remotes = Array.from(this.game.remotePlayers.values())
      .map((rp) => {
        const pst = vc.getPeerStatus(rp.snap.id);
        return [
          rp.snap.id,
          rp.snap.name,
          rp.snap.classId,
          rp.snap.level,
          rp.snap.isHost ? 1 : 0,
          pst.joined ? 1 : 0,
          pst.muted ? 1 : 0,
          pst.localMuted ? 1 : 0,
        ].join(":");
      })
      .sort()
      .join("|");

    const act = this.game.coopActivities.state;
    const actSig = act ? `${act.kind}:${act.title}` : "none";
    const run = this.game.activeDungeonRun;
    const netRun = run ? null : this.game.syncedDungeonState;
    const runSig = run
      ? `${run.runId}:${run.status}:${run.currentRoomIndex}:${run.rooms.length}:${run.teamLivesRemaining}:${run.shisaSpawnedThisRun ? 1 : 0}`
      : netRun
        ? `${netRun.runId}:${netRun.status}:${netRun.currentRoomIndex}:${netRun.totalRooms}:${netRun.teamLivesRemaining}:${netRun.shisaSpawnedThisRun ? 1 : 0}`
        : "none";
    const shisa = this.game.activeShisaEntity;
    const shisaSig = shisa ? `${shisa.roomIndex}:${shisa.claimed ? 1 : 0}` : "0";
    const friendSig = this.game.getFriendIds().slice().sort().join(",");
    const tradeSig = this.game.activeTradingLobbyTierId ?? "none";

    return [
      coop.isConnected ? "1" : "0",
      coop.isHost ? "1" : "0",
      coop.mode,
      coop.status,
      coop.statusDetail,
      coop.roomCode,
      this.busy ? "1" : "0",
      this.game.running ? "1" : "0",
      this.game.isCharacterNameLocked() ? "1" : "0",
      p.classId,
      p.level,
      vc.joined ? "1" : "0",
      vc.muted ? "1" : "0",
      vc.deafened ? "1" : "0",
      vc.pushToTalk ? "1" : "0",
      vc.listenOnly ? "1" : "0",
      vc.lastMicError ?? "",
      vc.statusNote,
      this.draftDungeonId,
      this.draftDifficulty,
      this.draftHardcore ? "1" : "0",
      runSig,
      shisaSig,
      friendSig,
      tradeSig,
      actSig,
      remotes,
    ].join("||");
  }

  private _updateLiveFields() {
    const p = this.game.player;
    const vc = this.game.voiceChat;

    const myHpEl = this.bodyEl.querySelector<HTMLElement>('[data-live-hp="self"]');
    if (myHpEl) {
      myHpEl.textContent = `HP ${Math.ceil(p.hp)}/${p.maxHp}`;
    }

    for (const rp of this.game.remotePlayers.values()) {
      const hpEl = this.bodyEl.querySelector<HTMLElement>(`[data-live-hp="${CSS.escape(rp.snap.id)}"]`);
      if (hpEl) {
        hpEl.textContent = `HP ${Math.ceil(rp.snap.hp)}/${rp.snap.maxHp}`;
      }
      const badgeEl = this.bodyEl.querySelector<HTMLElement>(`[data-live-voice="${CSS.escape(rp.snap.id)}"]`);
      if (badgeEl) {
        const pst = vc.getPeerStatus(rp.snap.id);
        if (!pst.joined) {
          badgeEl.className = "coop-voice-pill off";
          badgeEl.textContent = "Chưa vào thoại";
        } else if (pst.speaking) {
          badgeEl.className = "coop-voice-pill speaking";
          badgeEl.textContent = "🗣 Đang nói";
        } else if (pst.muted) {
          badgeEl.className = "coop-voice-pill muted";
          badgeEl.textContent = "🔇 Tắt mic";
        } else {
          badgeEl.className = "coop-voice-pill on";
          badgeEl.textContent = "🎙 Đang nghe";
        }
      }
    }

    const myVoiceEl = this.bodyEl.querySelector<HTMLElement>("#coop-my-voice-badge");
    if (myVoiceEl) {
      if (!vc.joined) {
        myVoiceEl.className = "coop-voice-pill off";
        myVoiceEl.textContent = "Thoại: TẮT";
      } else if (vc.deafened) {
        myVoiceEl.className = "coop-voice-pill muted";
        myVoiceEl.textContent = "🎧 Đã tắt loa";
      } else if (!vc.isTransmittingAllowed) {
        myVoiceEl.className = "coop-voice-pill muted";
        myVoiceEl.textContent = `🔇 Mic tắt${vc.pushToTalk ? " · Giữ [Z]" : ""}`;
      } else if (vc.speaking) {
        myVoiceEl.className = "coop-voice-pill speaking";
        myVoiceEl.textContent = "🗣 Đang nói";
      } else {
        myVoiceEl.className = "coop-voice-pill on";
        myVoiceEl.textContent = "🎙 Sẵn sàng";
      }
    }

    const act = this.game.coopActivities.state;
    if (act) {
      const progEl = this.bodyEl.querySelector<HTMLElement>("#coop-act-progress");
      if (progEl) progEl.textContent = `${act.progress}/${act.targetProgress}`;
      const timeEl = this.bodyEl.querySelector<HTMLElement>("#coop-act-timeleft");
      if (timeEl) timeEl.textContent = `⏱ ${Math.ceil(act.timeLeft)}s`;
    }
  }

  render(force = false) {
    if (this.root.classList.contains("hidden")) return;
    this._syncDraftFromGame(false);

    if (!force && this._hasFocusedControl()) {
      this._updateLiveFields();
      return;
    }

    const nextSig = this._computeRenderSignature();
    if (!force && nextSig === this.lastRenderSig) {
      this._updateLiveFields();
      return;
    }

    const prevScroll = this.bodyEl.scrollTop;
    this.lastRenderSig = nextSig;

    if (this.game.coop.isConnected) {
      this._renderConnectedRoom();
    } else {
      this._renderLobbySetup();
    }

    this.bodyEl.scrollTop = prevScroll;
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

  private _renderVoiceBar(): string {
    const vc = this.game.voiceChat;
    const micErr = formatMicErrorVi(vc.lastMicError);
    return `
      <div class="coop-voice-bar">
        <div class="coop-voice-info">
          <b>🎙 VOICE CHAT TỔ ĐỘI:</b>
          <span id="coop-voice-status-note">${escapeHtml(vc.statusNote)}</span>
        </div>
        <div class="coop-voice-controls">
          ${
            !vc.joined
              ? `<button id="btn-voice-join" type="button" class="px-btn sm good">🎙 THAM GIA THOẠI [Z]</button>`
              : `
                <button id="btn-voice-mute" type="button" class="px-btn sm ${vc.muted ? "warn" : "good"}">${vc.muted ? "🔇 BẬT MIC" : "🎙 TẮT MIC"}</button>
                <button id="btn-voice-deafen" type="button" class="px-btn sm ${vc.deafened ? "warn" : ""}">${vc.deafened ? "🔈 BẬT LOA" : "🎧 TẮT LOA"}</button>
                <label class="coop-ptt-toggle" title="Giữ phím [Z] trong trận hoặc nút GIỮ NÓI trên điện thoại để mở Mic">
                  <input type="checkbox" id="chk-voice-ptt" ${vc.pushToTalk ? "checked" : ""} />
                  <span>Giữ [Z] nói</span>
                </label>
                <button id="btn-voice-leave" type="button" class="px-btn sm warn">✕ RỜI THOẠI</button>
              `
          }
        </div>
        ${micErr ? `<div id="coop-voice-error-banner" class="coop-voice-err">⚠ ${escapeHtml(micErr)}</div>` : ""}
      </div>
    `;
  }

  private _renderDungeonQuestSection(): string {
    const coop = this.game.coop;
    const isGuestLocked = coop.isConnected && !coop.isHost;
    const party = this.game.getDungeonLobbyPartyMembers();
    const dDef = DUNGEON_DEFS[this.draftDungeonId];
    const diffDef = DIFFICULTY_DEFS[this.draftDifficulty];
    const entryCheck = canPartyEnterDungeon(party, this.draftDungeonId, this.draftDifficulty);
    const enemyRooms = getDungeonEnemyRoomCount(this.draftDungeonId, this.draftDifficulty);
    const totalRoomCount = enemyRooms + 2;
    const hcWarning = getHardcoreCarryWarning(this.draftHardcore);
    const carrySuggest = shouldSuggestHardcoreCarry(party, entryCheck.requiredLevel);

    const friendIds = this.game.getFriendIds();
    const friendsInRoom = countFriendsInRoom(
      party.map((m) => m.id),
      friendIds,
      coop.localId
    );
    const friendBonusPct = Math.round(computeFriendExpBonus(friendsInRoom) * 100);

    const activeRun = this.game.activeDungeonRun;
    const netRun = activeRun ? null : this.game.syncedDungeonState;
    const curRunDungeonId = activeRun?.dungeonId ?? netRun?.dungeonId ?? null;
    const curRunDifficulty = activeRun?.difficulty ?? netRun?.difficulty ?? null;
    const curRunHardcore = activeRun ? activeRun.hardcore : Boolean(netRun?.hardcore);
    const curRunStatus = activeRun?.status ?? netRun?.status ?? null;
    const curRoomIdx = activeRun?.currentRoomIndex ?? netRun?.currentRoomIndex ?? 0;
    const curTotalRooms = activeRun?.rooms.length ?? netRun?.totalRooms ?? totalRoomCount;
    const curLives = activeRun?.teamLivesRemaining ?? netRun?.teamLivesRemaining ?? 0;
    const curInitLives = activeRun?.initialTeamLives ?? netRun?.initialTeamLives ?? (curRunHardcore ? 1 : 3);
    const curRoomObj = activeRun?.getCurrentRoom();
    const curRoomKind = curRoomObj?.kind ?? (curRoomIdx === 0 ? "spawn" : curRoomIdx >= curTotalRooms - 1 ? "boss" : "enemy");
    const curRoomLabel =
      curRoomKind === "spawn"
        ? "Phòng Khởi Đầu (Spawn)"
        : curRoomKind === "boss"
          ? "Phòng Boss Cuối"
          : `Phòng Enemy ${curRoomIdx}/${Math.max(1, curTotalRooms - 2)}`;
    const shisa = this.game.activeShisaEntity;
    const shisaClaimed = Boolean(shisa?.claimed);
    const shisaPresent = Boolean(shisa);

    const dungeonOptions = DUNGEON_ORDER.map((dId) => {
      const def = DUNGEON_DEFS[dId];
      const minLv = def.minLevelByDifficulty[this.draftDifficulty];
      const roomLabel = def.proceduralRooms ? "3..7 Phòng Ngẫu Nhiên" : `${def.fixedRoomCount ?? 5} Phòng`;
      return `<option value="${dId}" ${this.draftDungeonId === dId ? "selected" : ""}>${escapeHtml(def.name)} (${roomLabel} · LV.${minLv}+)</option>`;
    }).join("");

    const diffOptions = DIFFICULTY_ORDER.map((diffId) => {
      const df = DIFFICULTY_DEFS[diffId];
      const reqLv = dDef.minLevelByDifficulty[diffId];
      const rooms = getDungeonEnemyRoomCount(this.draftDungeonId, diffId);
      const roomSuffix = dDef.proceduralRooms ? ` · ${rooms} Phòng Quái` : "";
      return `<option value="${diffId}" ${this.draftDifficulty === diffId ? "selected" : ""}>${escapeHtml(df.shortLabel)} (LV.${reqLv}+ · x${df.expMult} EXP${roomSuffix})</option>`;
    }).join("");

    const lockBanner = !entryCheck.allowed
      ? `<div id="coop-dungeon-lock-banner" class="coop-dungeon-lock-banner">
          🔒 <b>Bị khóa — Cần LV.${entryCheck.requiredLevel} (không thể nhảy cóc)</b>
          <div style="margin-top:4px">${escapeHtml(entryCheck.reason ?? `Cần toàn bộ thành viên đạt LV.${entryCheck.requiredLevel}.`)}</div>
        </div>`
      : `<div class="coop-dungeon-ready-strip">
          ✔ Đội đủ điều kiện LV.${entryCheck.requiredLevel}+ · <b>${escapeHtml(dDef.name)}</b> (${escapeHtml(diffDef.shortLabel)} · ${totalRoomCount} Phòng: 1 Spawn + ${enemyRooms} Enemy + 1 Boss)
          ${dDef.proceduralRooms ? `· <span>Tầng ngẫu nhiên mỗi lượt!</span>` : ""}
        </div>`;

    const hcWarningBanner = this.draftHardcore
      ? `<div id="coop-hardcore-warning" class="coop-hardcore-banner">
          ⚠️ <b>Hardcore chỉ có 1 mạng — thành viên cấp thấp hãy đứng lùi lại phía sau!</b>
          <div>${escapeHtml(hcWarning ?? "")}</div>
        </div>`
      : carrySuggest
        ? `<div class="coop-carry-hint">💡 Phát hiện chênh lệch cấp trong đội (có người kéo cấp cao): có thể bật <b>Hardcore (+35% EXP &amp; Drop)</b> để farm nhanh!</div>`
        : "";

    const activeRunCard =
      curRunStatus === "active" || curRunStatus === "cleared"
        ? `
          <div id="coop-active-dungeon-card" class="coop-active-dungeon-card ${curRunStatus}">
            <div class="coop-active-dungeon-head">
              <div>
                <b>🏰 ${escapeHtml(DUNGEON_DEFS[curRunDungeonId!]?.name ?? curRunDungeonId ?? "Dungeon")} · ${escapeHtml(DIFFICULTY_DEFS[curRunDifficulty!]?.shortLabel ?? curRunDifficulty ?? "")}</b>
                <div class="coop-active-dungeon-sub">
                  <span>📍 ${escapeHtml(curRoomLabel)} (${curRoomIdx + 1}/${curTotalRooms})</span>
                  <span>· ${curRunHardcore ? "☠ Hardcore" : "🛡 Thường"} ❤️ ${curLives}/${curInitLives}</span>
                  <span>· 🍗 ${escapeHtml(KHO_GA_SHISA_DEF.name)} (1/3): ${shisaPresent ? (shisaClaimed ? "✔ Đã hạ & nhận thưởng" : "✨ ĐÃ XUẤT HIỆN! Nhấn [F]") : "Chưa xuất hiện"}</span>
                </div>
              </div>
              <div class="coop-active-dungeon-actions">
                ${
                  shisaPresent && !shisaClaimed
                    ? `<button type="button" id="btn-dungeon-claim-shisa" class="px-btn sm good">🍗 NHẬN SHISA [F]</button>`
                    : ""
                }
                ${
                  activeRun?.status === "active" && !isGuestLocked
                    ? `<button type="button" id="btn-dungeon-advance" class="px-btn sm primary">🚪 QUA PHÒNG TIẾP</button>`
                    : ""
                }
                <button type="button" id="btn-dungeon-exit" class="px-btn sm warn">↩ RỜI HẦM NGỤC</button>
              </div>
            </div>
          </div>
        `
        : "";

    const friendChips = friendIds
      .map((fid) => {
        const remoteMatch = Array.from(this.game.remotePlayers.values()).find((r) => r.snap.id === fid);
        const label = remoteMatch ? `${remoteMatch.snap.name} (${fid.slice(0, 6)})` : fid;
        const inRoom = party.some((m) => m.id === fid);
        return `
          <span class="coop-friend-chip ${inRoom ? "in-room" : ""}">
            <span>${inRoom ? "★" : "○"} ${escapeHtml(label)}</span>
            <button type="button" class="coop-friend-del" data-remove-friend="${escapeHtml(fid)}" title="Xóa bạn bè">✕</button>
          </span>
        `;
      })
      .join("");

    return `
      <div class="section-hdr">🏰 DUNGEON QUEST PARTY &amp; CARRY HELPER</div>
      <div class="coop-dungeon-panel">
        <div class="coop-dungeon-grid">
          <div class="coop-field">
            <label for="coop-dungeon-select">Hầm Ngục (5 Tuyến Chính):</label>
            <select id="coop-dungeon-select" class="px-input" ${isGuestLocked ? "disabled" : ""}>${dungeonOptions}</select>
          </div>
          <div class="coop-field">
            <label for="coop-difficulty-select">Độ Khó (${dDef.proceduralRooms ? "Desert Temple 3..7 Phòng" : "Bố cục cố định"}):</label>
            <select id="coop-difficulty-select" class="px-input" ${isGuestLocked ? "disabled" : ""}>${diffOptions}</select>
          </div>
        </div>

        <div class="coop-dungeon-controls-row">
          <label class="coop-hc-toggle">
            <input type="checkbox" id="chk-dungeon-hardcore" ${this.draftHardcore ? "checked" : ""} ${isGuestLocked ? "disabled" : ""} />
            <span>☠ <b>Hardcore</b> (1 Mạng Duy Nhất · +35% EXP &amp; Drop)</span>
          </label>
          <div class="coop-dungeon-btns">
            <button type="button" id="btn-dungeon-carry-preset" class="px-btn sm" ${isGuestLocked ? "disabled" : ""} style="border-color:#ffe066;color:#ffe066">🎯 Chọn Hầm Ngục Kéo Cấp Tối Ưu</button>
            <button type="button" id="btn-dungeon-launch" class="px-btn sm good" ${!entryCheck.allowed || isGuestLocked ? "disabled aria-disabled=\"true\"" : ""}>
              ${!entryCheck.allowed ? `🔒 CẦN LV.${entryCheck.requiredLevel}` : isGuestLocked ? "⏳ CHỜ CHỦ PHÒNG" : "⚔ BẮT ĐẦU HẦM NGỤC"}
            </button>
          </div>
        </div>

        ${lockBanner}
        ${hcWarningBanner}
        ${activeRunCard}

        <div class="coop-friend-bonus-box">
          <div class="coop-friend-bonus-hdr">
            <span>🤝 <b>Điểm Bạn Bè:</b> +3% × ${friendsInRoom} bạn trong phòng = <b style="color:#44ee88">+${friendBonusPct}% EXP</b> (Tối đa +30% · 10 bạn)</span>
            <span class="coop-no-split-pill">⚔ EXP &amp; Vàng KHÔNG chia đôi · Carry giữ 100% sát thương</span>
          </div>
          <div class="coop-friend-manage-row">
            <input id="coop-inp-friend-id" class="px-input" type="text" value="${escapeHtml(this.friendIdDraft)}" placeholder="Nhập ID bạn bè để kết bạn..." />
            <button type="button" id="btn-coop-add-friend" class="px-btn sm primary">+ KẾT BẠN</button>
          </div>
          ${friendChips ? `<div class="coop-friend-chips">${friendChips}</div>` : `<div style="font-size:12px;color:#94a3b8;margin-top:6px">Chưa có bạn bè nào — bấm <b>⭐ Kết bạn</b> ở danh sách thành viên hoặc nhập ID bạn bè.</div>`}
        </div>
      </div>
    `;
  }

  private _renderTradingLobbiesSection(): string {
    const playerLv = this.game.player?.level ?? 1;
    const unlockedCount = this.game.getUnlockedTradingLobbies().length;
    const cards = TRADING_LOBBY_TIER_LIST.map((tier) => {
      const check = canEnterTradingLobby(playerLv, tier.id);
      const isCurrent = this.game.activeTradingLobbyTierId === tier.id;
      return `
        <div class="coop-trade-card ${isCurrent ? "active" : ""} ${check.allowed ? "" : "locked"}">
          <div class="coop-trade-hdr">
            <b>${escapeHtml(tier.name)}</b>
            <span class="coop-trade-lv-pill ${check.allowed ? "ok" : "locked"}">${check.allowed ? `LV.${tier.minLevel}+` : `🔒 LV.${tier.minLevel}+`}</span>
          </div>
          <div class="coop-trade-meta">Trang bị khuyến nghị: <b>${escapeHtml(tier.recommendedTierLabel)}</b> · Tối đa ${tier.maxCapacity} người</div>
          <div class="coop-trade-desc">${escapeHtml(tier.desc)}</div>
          <button type="button" class="px-btn sm ${isCurrent ? "good" : check.allowed ? "primary" : "disabled"}" data-enter-trade-lobby="${tier.id}" ${check.allowed ? "" : "disabled aria-disabled=\"true\""}>
            ${isCurrent ? "✓ ĐANG Ở SẢNH NÀY" : check.allowed ? "🏛 VÀO SẢNH GIAO DỊCH" : `🔒 CẦN LV.${tier.minLevel}`}
          </button>
        </div>
      `;
    }).join("");

    return `
      <div class="section-hdr">🏛 SẢNH GIAO DỊCH PHÂN CẤP (${unlockedCount}/${TRADING_LOBBY_TIER_LIST.length} ĐÃ MỞ KHÓA)</div>
      <div class="coop-trade-grid">${cards}</div>
    `;
  }

  private _renderActivitiesSection(partySize: number): string {
    const act = this.game.coopActivities.state;
    const activeBanner = act
      ? `
        <div class="coop-active-challenge">
          <div>
            <b>${escapeHtml(act.title)}</b> · <span id="coop-act-progress" style="color:#70f0b4">${act.progress}/${act.targetProgress}</span> · <span id="coop-act-timeleft">⏱ ${Math.ceil(act.timeLeft)}s</span>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px">${escapeHtml(act.objectiveText)}</div>
          </div>
          <button id="btn-coop-act-cancel" type="button" class="px-btn sm warn">✕ DỪNG</button>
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

  private _bindDungeonAndTradingHandlers() {
    const dungeonSel = this.bodyEl.querySelector<HTMLSelectElement>("#coop-dungeon-select");
    const diffSel = this.bodyEl.querySelector<HTMLSelectElement>("#coop-difficulty-select");
    const hcChk = this.bodyEl.querySelector<HTMLInputElement>("#chk-dungeon-hardcore");

    const applySelection = () => {
      const nextDungeon = (dungeonSel?.value as DungeonId) || this.draftDungeonId;
      const nextDiff = (diffSel?.value as DifficultyId) || this.draftDifficulty;
      const nextHc = Boolean(hcChk?.checked);
      this.draftDungeonId = nextDungeon;
      this.draftDifficulty = nextDiff;
      this.draftHardcore = nextHc;
      const check = canPartyEnterDungeon(this.game.getDungeonLobbyPartyMembers(), nextDungeon, nextDiff);
      if (check.allowed && (!this.game.coop.isConnected || this.game.coop.isHost)) {
        this.game.configureDungeonRun(nextDungeon, nextDiff, nextHc);
        this.lastSyncedGameCfgSig = `${nextDungeon}:${nextDiff}:${nextHc ? 1 : 0}`;
      }
      this.render(true);
    };

    dungeonSel?.addEventListener("change", () => {
      sfx.playUiClick();
      applySelection();
    });
    diffSel?.addEventListener("change", () => {
      sfx.playUiClick();
      applySelection();
    });
    hcChk?.addEventListener("change", () => {
      sfx.playUiClick();
      applySelection();
    });

    this.bodyEl.querySelector("#btn-dungeon-carry-preset")?.addEventListener("click", () => {
      sfx.playUiClick();
      const best = this.game.getHighestUnlockedDungeonForParty();
      const party = this.game.getDungeonLobbyPartyMembers();
      const suggestHc = shouldSuggestHardcoreCarry(party, best.requiredLevel);
      this.draftDungeonId = best.dungeonId;
      this.draftDifficulty = best.difficulty;
      this.draftHardcore = suggestHc;
      const res = this.game.configureDungeonRun(best.dungeonId, best.difficulty, suggestHc);
      if (res.ok) {
        this.lastSyncedGameCfgSig = `${best.dungeonId}:${best.difficulty}:${suggestHc ? 1 : 0}`;
        this.game.uiToast(
          `🎯 Đã chọn Hầm Ngục kéo cấp tối ưu: ${DUNGEON_DEFS[best.dungeonId].name} (${DIFFICULTY_DEFS[best.difficulty].shortLabel}${suggestHc ? " · Hardcore" : ""})!`,
          "good"
        );
      }
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-dungeon-launch")?.addEventListener("click", () => {
      sfx.playUiClick();
      if (!this.game.running) {
        this.game.startNewGame(this.game.player.classId, false);
        this.game.setModal("coop");
      }
      const res = this.game.startDungeonRun({
        dungeonId: this.draftDungeonId,
        difficulty: this.draftDifficulty,
        hardcore: this.draftHardcore,
        autoEnterFirstEnemyRoom: true,
      });
      if (!res.ok) {
        sfx.playForgeFail();
        this.render(true);
        return;
      }
      this.game.closeCoopModal();
    });

    this.bodyEl.querySelector("#btn-dungeon-claim-shisa")?.addEventListener("click", () => {
      if (this.game.claimActiveShisaBonus()) {
        this.render(true);
      }
    });

    this.bodyEl.querySelector("#btn-dungeon-advance")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.advanceActiveDungeonRoom();
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-dungeon-exit")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.exitDungeonRun(false);
      this.render(true);
    });

    const friendInp = this.bodyEl.querySelector<HTMLInputElement>("#coop-inp-friend-id");
    friendInp?.addEventListener("input", () => {
      this.friendIdDraft = friendInp.value;
    });

    this.bodyEl.querySelector("#btn-coop-add-friend")?.addEventListener("click", () => {
      sfx.playUiClick();
      const rawId = (friendInp?.value ?? this.friendIdDraft).trim();
      if (!rawId) {
        this.game.uiToast("Nhập ID người chơi muốn kết bạn.", "warn");
        return;
      }
      if (this.game.addFriend(rawId)) {
        this.friendIdDraft = "";
        this.game.uiToast(`⭐ Đã thêm bạn bè (${rawId}) — nhận +3% EXP khi cùng phòng!`, "good");
        this.render(true);
      } else {
        this.game.uiToast("ID không hợp lệ hoặc đã có trong danh sách bạn bè.", "warn");
      }
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-remove-friend]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const fid = btn.dataset.removeFriend ?? "";
        if (this.game.removeFriend(fid)) {
          this.render(true);
        }
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-enter-trade-lobby]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const tierId = btn.dataset.enterTradeLobby as TradingLobbyTierId;
        this.game.enterTradingLobby(tierId);
        this.render(true);
      });
    });
  }

  private _bindActivityButtons() {
    this.bodyEl.querySelector("#btn-coop-act-cancel")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.cancelCoopActivity();
      this.render(true);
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
          <div class="tut-callout-title">🤝 TỔ ĐỘI CO-OP &amp; HẦM NGỤC (TỐI ĐA ${MAX_COOP_PLAYERS} NGƯỜI CHƠI)</div>
          <div class="tut-callout-sub">
            Hỗ trợ <b>Voice Chat thời gian thực [Z]</b>, <b>5 Hầm Ngục (Desert Temple 3..7 Phòng + Hardcore Carry)</b>, <b>Điểm Bạn Bè +3%/bạn</b>, <b>6 Tín hiệu Ping [T]</b>, <b>Biểu cảm [Y]</b> &amp; <b>Sảnh Giao Dịch Phân Cấp</b>!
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
            <button type="button" class="px-btn sm ${coop.mode === "webrtc" ? "active primary" : ""}" data-coop-mode="webrtc">
              🌐 Online Trực Tiếp (Web / Mobile P2P)
            </button>
            <button type="button" class="px-btn sm ${coop.mode === "ws" ? "active primary" : ""}" data-coop-mode="ws">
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
          <button id="btn-coop-host" type="button" class="px-btn good big" ${this.busy ? "disabled" : ""}>
            ${this.busy ? "⏳ ĐANG KHỞI TẠO..." : "➕ TẠO PHÒNG & LẤY MÃ"}
          </button>
        </div>

        <div class="coop-action-card" style="border-color:#5ef2ff">
          <div class="coop-card-title" style="color:#5ef2ff">🚀 THAM GIA PHÒNG BẠN BÈ (GUEST)</div>
          <p>Nhập <b>Mã Phòng 6 ký tự</b> do Chủ phòng gửi để đồng bộ vào thế giới của đội:</p>
          <div class="coop-join-row">
            <input id="coop-inp-code" class="px-input code-input" type="text" maxlength="8" value="${escapeHtml(this.joinCodeDraft)}" placeholder="VD: PX84K9" />
            <button id="btn-coop-join" type="button" class="px-btn primary big" ${this.busy ? "disabled" : ""}>
              VÀO PHÒNG
            </button>
          </div>
        </div>
      </div>

      ${this._renderDungeonQuestSection()}
      ${this._renderTradingLobbiesSection()}
      ${this.game.running ? this._renderActivitiesSection(1) : ""}
    `;

    const nameInp = this.bodyEl.querySelector("#coop-inp-name") as HTMLInputElement | null;
    const wsInp = this.bodyEl.querySelector("#coop-inp-ws") as HTMLInputElement | null;
    const codeInp = this.bodyEl.querySelector("#coop-inp-code") as HTMLInputElement | null;

    codeInp?.addEventListener("input", () => {
      this.joinCodeDraft = normalizeRoomCode(codeInp.value);
    });
    nameInp?.addEventListener("input", () => {
      if (!this.game.isCharacterNameLocked()) {
        this._saveNickname(nameInp.value);
      }
    });
    wsInp?.addEventListener("input", () => {
      this.game.coop.wsServerUrl = wsInp.value.trim();
    });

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
        this.render(true);
      });
    });

    this.bodyEl.querySelector("#btn-coop-host")?.addEventListener("click", async () => {
      if (this.busy) return;
      sfx.playUiClick();
      if (nameInp) this._saveNickname(nameInp.value);
      if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
      const wasAtTitle = !this.game.running;
      this.busy = true;
      this.render(true);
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
        this.render(true);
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
      this.render(true);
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
        this.render(true);
      }
    });

    this._bindDungeonAndTradingHandlers();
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
    const friendSet = new Set(this.game.getFriendIds());
    const myDisplayName = disambiguateCoopDisplayName(
      coop.playerName,
      this.game.activeAccountId ?? coop.localId,
      remotes.map((rp) => rp.snap.name)
    );

    const myVoiceBadge = !vc.joined
      ? `<span id="coop-my-voice-badge" class="coop-voice-pill off">Thoại: TẮT</span>`
      : vc.deafened
        ? `<span id="coop-my-voice-badge" class="coop-voice-pill muted">🎧 Đã tắt loa</span>`
        : !vc.isTransmittingAllowed
          ? `<span id="coop-my-voice-badge" class="coop-voice-pill muted">🔇 Mic tắt${vc.pushToTalk ? " · Giữ [Z]" : ""}</span>`
          : vc.speaking
            ? `<span id="coop-my-voice-badge" class="coop-voice-pill speaking">🗣 Đang nói</span>`
            : `<span id="coop-my-voice-badge" class="coop-voice-pill on">🎙 Sẵn sàng</span>`;

    const memberRows = [
      `
        <div class="coop-member-card me">
          <div class="coop-member-left">
            <span class="coop-role-pill ${coop.isHost ? "host" : "guest"}">${coop.isHost ? "👑 CHỦ PHÒNG" : "★ BẠN"}</span>
            <b style="color:${myCls.accent}">${escapeHtml(myDisplayName)}</b>
            <span style="color:#9ba7c7;font-size:12px">${myCls.vnName} · LV.${p.level}</span>
            ${myVoiceBadge}
          </div>
          <div data-live-hp="self" style="font-size:12px;color:#44ee88">HP ${Math.ceil(p.hp)}/${p.maxHp}</div>
        </div>
      `,
      ...remotes.map((rp) => {
        const rCls = getClassDef(rp.snap.classId);
        const remoteDisplay = disambiguateCoopDisplayName(
          rp.snap.name,
          rp.snap.id,
          [coop.playerName, ...remotes.filter((other) => other.snap.id !== rp.snap.id).map((o) => o.snap.name)]
        );
        const isFriend = friendSet.has(rp.snap.id);
        const pst = vc.getPeerStatus(rp.snap.id);
        const peerVoiceBadge = !pst.joined
          ? `<span data-live-voice="${escapeHtml(rp.snap.id)}" class="coop-voice-pill off">Chưa vào thoại</span>`
          : pst.speaking
            ? `<span data-live-voice="${escapeHtml(rp.snap.id)}" class="coop-voice-pill speaking">🗣 Đang nói</span>`
            : pst.muted
              ? `<span data-live-voice="${escapeHtml(rp.snap.id)}" class="coop-voice-pill muted">🔇 Tắt mic</span>`
              : `<span data-live-voice="${escapeHtml(rp.snap.id)}" class="coop-voice-pill on">🎙 Đang nghe</span>`;
        return `
          <div class="coop-member-card">
            <div class="coop-member-left">
              <span class="coop-role-pill ${rp.snap.isHost ? "host" : "guest"}">${rp.snap.isHost ? "👑 HOST" : "ĐỒNG ĐỘI"}</span>
              <b style="color:${rCls.accent}">${escapeHtml(remoteDisplay)}</b>
              <span style="color:#9ba7c7;font-size:12px">${rCls.vnName} · LV.${rp.snap.level}</span>
              ${isFriend ? `<span class="coop-friend-badge">⭐ Bạn (+3% EXP)</span>` : ""}
              ${peerVoiceBadge}
            </div>
            <div class="coop-member-actions">
              ${
                pst.joined
                  ? `
                    <button type="button" class="px-btn sm ${pst.localMuted ? "warn" : ""}" data-peer-mute="${escapeHtml(rp.snap.id)}" title="Tắt/Bật tiếng người này">${pst.localMuted ? "🔇" : "🔊"}</button>
                    <input type="range" min="0" max="100" value="${Math.round(pst.volume * 100)}" data-peer-vol="${escapeHtml(rp.snap.id)}" class="coop-peer-vol-slider" title="Âm lượng đồng đội" />
                  `
                  : ""
              }
              <button type="button" class="px-btn sm ${isFriend ? "good" : ""}" data-toggle-friend="${escapeHtml(rp.snap.id)}" title="Bật/Tắt Bạn Bè (+3% EXP cùng phòng)">
                ${isFriend ? "✓ Bạn" : "⭐ Kết bạn"}
              </button>
              <span data-live-hp="${escapeHtml(rp.snap.id)}" style="font-size:12px;color:#44ee88">HP ${Math.ceil(rp.snap.hp)}/${rp.snap.maxHp}</span>
              <button type="button" class="px-btn sm primary" data-tp-peer="${escapeHtml(rp.snap.id)}">⚡ DỊCH CHUYỂN TỚI</button>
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
          <button id="btn-copy-code" type="button" class="px-btn sm good">📋 COPY MÃ PHÒNG</button>
          <button id="btn-share-link" type="button" class="px-btn sm primary">🔗 CHIA SẺ LINK MỜI</button>
          <button id="btn-coop-ping" type="button" class="px-btn sm" style="border-color:#ffe066;color:#ffe066">📍 TẬP HỢP [T]</button>
          <button id="btn-coop-leave" type="button" class="px-btn sm warn">🚪 RỜI PHÒNG</button>
        </div>
      </div>

      <div class="coop-invite-url-box">
        <span>Link vào nhanh cho điện thoại/PC:</span>
        <code>${escapeHtml(inviteUrl)}</code>
      </div>

      ${this._renderVoiceBar()}

      <div class="coop-comm-strips">
        <div><span class="coop-strip-lbl">📍 PING NHANH [T]:</span> ${pingStrip}</div>
        <div><span class="coop-strip-lbl">😊 BIỂU CẢM [Y]:</span> ${emoteStrip}</div>
      </div>

      <div class="section-hdr">👥 THÀNH VIÊN TRONG TỔ ĐỘI (${totalCount}/${MAX_COOP_PLAYERS})</div>
      <div class="coop-member-list">${memberRows}</div>

      ${this._renderDungeonQuestSection()}
      ${this._renderTradingLobbiesSection()}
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
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-voice-join")?.addEventListener("click", async () => {
      sfx.playUiClick();
      await vc.joinVoice(remotes.map((r) => r.snap.id));
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-voice-leave")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.leaveVoice();
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-voice-mute")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.toggleMute();
      this.render(true);
    });

    this.bodyEl.querySelector("#btn-voice-deafen")?.addEventListener("click", () => {
      sfx.playUiClick();
      vc.toggleDeafen();
      this.render(true);
    });

    this.bodyEl.querySelector<HTMLInputElement>("#chk-voice-ptt")?.addEventListener("change", (ev) => {
      sfx.playUiClick();
      vc.setPushToTalkMode((ev.currentTarget as HTMLInputElement).checked);
      this.render(true);
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-peer-mute]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const pid = btn.dataset.peerMute!;
        vc.setPeerLocalMute(pid, !vc.getPeerStatus(pid).localMuted);
        this.render(true);
      });
    });

    this.bodyEl.querySelectorAll<HTMLInputElement>("[data-peer-vol]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const pid = inp.dataset.peerVol!;
        vc.setPeerVolume(pid, Number(inp.value) / 100);
      });
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-toggle-friend]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const pid = btn.dataset.toggleFriend!;
        if (this.game.getFriendIds().includes(pid)) {
          this.game.removeFriend(pid);
          this.game.uiToast("Đã bỏ khỏi danh sách bạn bè.", "info");
        } else {
          this.game.addFriend(pid);
          this.game.uiToast("⭐ Đã kết bạn! (+3% EXP khi cùng phòng)", "good");
        }
        this.render(true);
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

    this._bindDungeonAndTradingHandlers();
    this._bindActivityButtons();
  }
}
