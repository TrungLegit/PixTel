import { getDedicatedServerApiBase, getQueryWsOverride, isHttpsPublicPage } from "../config/api";
import { getClassDef } from "../data/classes";
import {
  MAX_COOP_PLAYERS,
  normalizeRoomCode,
  type CoopActivityKind,
  type CoopEmoteId,
  type CoopPingKind,
  type CoopTransportMode,
  type PublicCoopRoomSummary,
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
import { NAMEPLATE_FX_CATALOG, type ProfileAvatarId } from "../data/achievements";
import { getOrBakePixelfxHero } from "../graphics/pixelfxHeroModels";
import { drawProfileAvatar } from "../graphics/profileCosmeticsRenderer";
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

export function formatMicErrorVi(errCode: string | null): string {
  if (!errCode || errCode === "none") return "";
  switch (errCode) {
    case "permission_denied":
      return "Trình duyệt chưa cấp quyền Micro (đang ở chế độ chỉ nghe).";
    case "not_found":
      return "Không tìm thấy Micro (đang ở chế độ chỉ nghe).";
    case "unavailable":
      return "Micro / WebRTC không khả dụng trên trình duyệt này.";
    default:
      return `Lỗi Mic (${errCode}) — vẫn có thể nghe đồng đội.`;
  }
}

/**
 * Simplified Co-op & Dungeon Quest Modal (`[P]`):
 * - Focused 2-card Create / Join flow with Cloud Relay + WebRTC Hybrid fallback
 * - Collapsible Advanced Network & Secondary Sections to eliminate visual clutter
 * - `lastRenderSig` structural caching so `10Hz` ticks preserve input focus and open accordions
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
  private draftIsPublic = false;
  private publicRooms: PublicCoopRoomSummary[] = [];
  private publicRoomsLoading = false;
  private publicRoomsError = "";
  private lastSyncedGameCfgSig = "";
  private advNetOpen = false;
  private lobbyExtrasOpen = false;
  private commOpen = false;
  private connTradeOpen = false;
  private connActOpen = false;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-coop")!;
    this.bodyEl = document.getElementById("coop-body")!;
    this.draftDungeonId = game.dungeonConfig?.dungeonId ?? "pixel_outskirts_crypt";
    this.draftDifficulty = game.dungeonConfig?.difficulty ?? "easy";
    this.draftHardcore = Boolean(game.dungeonConfig?.hardcore);
    this.lastSyncedGameCfgSig = `${this.draftDungeonId}:${this.draftDifficulty}:${this.draftHardcore ? 1 : 0}`;
    this.advNetOpen = game.coop.mode === "ws" && !this._isShortViewport();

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

  private _isShortViewport(): boolean {
    return typeof window !== "undefined" && window.innerHeight <= 500;
  }

  setDraftCode(code: string) {
    this.joinCodeDraft = normalizeRoomCode(code);
  }

  show(prefillCode?: string) {
    if (prefillCode) this.joinCodeDraft = normalizeRoomCode(prefillCode);
    this.advNetOpen = this.game.coop.mode === "ws" && !this._isShortViewport();
    this._syncDraftFromGame(true);
    this.lastRenderSig = "";
    this.root.classList.remove("hidden");
    this.render(true);
    if (
      !this.game.coop.isConnected &&
      (this.game.coop.mode === "ws" || Boolean(getDedicatedServerApiBase()) || Boolean(getQueryWsOverride()))
    ) {
      void this._refreshPublicRooms(false);
    }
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
          rp.snap.avatarId ?? "auto",
          rp.snap.tagname ?? "",
          rp.snap.nameplateFx ?? "classic",
          rp.snap.honorPoints ?? 0,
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
      this.game.profile.avatarId,
      this.game.profile.tagname,
      this.game.profile.nameplateFx,
      this.game.getHonorPoints(),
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
      this.draftIsPublic ? "1" : "0",
      this.publicRoomsLoading ? "1" : "0",
      this.publicRoomsError,
      this.publicRooms.map((r) => `${r.roomCode}:${r.memberCount}:${r.hostName}`).join(","),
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
          <b>🎙 Thoại tổ đội:</b>
          <span id="coop-voice-status-note">${escapeHtml(vc.statusNote)}</span>
        </div>
        <div class="coop-voice-controls">
          ${
            !vc.joined
              ? `<button id="btn-voice-join" type="button" class="px-btn sm good">🎙 Vào thoại [Z]</button>`
              : `
                <button id="btn-voice-mute" type="button" class="px-btn sm ${vc.muted ? "warn" : "good"}">${vc.muted ? "🔇 Bật mic" : "🎙 Tắt mic"}</button>
                <button id="btn-voice-deafen" type="button" class="px-btn sm ${vc.deafened ? "warn" : ""}">${vc.deafened ? "🔈 Bật loa" : "🎧 Tắt loa"}</button>
                <label class="coop-ptt-toggle" title="Giữ [Z] hoặc nút nói trên màn hình để mở mic">
                  <input type="checkbox" id="chk-voice-ptt" ${vc.pushToTalk ? "checked" : ""} />
                  <span>Giữ [Z]</span>
                </label>
                <button id="btn-voice-leave" type="button" class="px-btn sm warn">✕ Rời</button>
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
        ? "Khởi đầu"
        : curRoomKind === "boss"
          ? "Phòng Boss"
          : `Phòng ${curRoomIdx}/${Math.max(1, curTotalRooms - 2)}`;
    const shisa = this.game.activeShisaEntity;
    const shisaClaimed = Boolean(shisa?.claimed);
    const shisaPresent = Boolean(shisa);

    const dungeonOptions = DUNGEON_ORDER.map((dId) => {
      const def = DUNGEON_DEFS[dId];
      const minLv = def.minLevelByDifficulty[this.draftDifficulty];
      const roomLabel = def.proceduralRooms ? "3–7 phòng" : `${def.fixedRoomCount ?? 5} phòng`;
      return `<option value="${dId}" ${this.draftDungeonId === dId ? "selected" : ""}>${escapeHtml(def.name)} (${roomLabel} · LV.${minLv}+)</option>`;
    }).join("");

    const diffOptions = DIFFICULTY_ORDER.map((diffId) => {
      const df = DIFFICULTY_DEFS[diffId];
      const reqLv = dDef.minLevelByDifficulty[diffId];
      const rooms = getDungeonEnemyRoomCount(this.draftDungeonId, diffId);
      const roomSuffix = dDef.proceduralRooms ? ` · ${rooms} phòng` : "";
      return `<option value="${diffId}" ${this.draftDifficulty === diffId ? "selected" : ""}>${escapeHtml(df.shortLabel)} (LV.${reqLv}+ · x${df.expMult} EXP${roomSuffix})</option>`;
    }).join("");

    const lockBanner = !entryCheck.allowed
      ? `<div id="coop-dungeon-lock-banner" class="coop-dungeon-lock-banner">
          🔒 <b>Cần LV.${entryCheck.requiredLevel}</b> — ${escapeHtml(entryCheck.reason ?? `Cả đội cần đạt LV.${entryCheck.requiredLevel}.`)}
        </div>`
      : `<div class="coop-dungeon-ready-strip">
          ✔ Sẵn sàng · <b>${escapeHtml(dDef.name)}</b> (${escapeHtml(diffDef.shortLabel)} · ${totalRoomCount} phòng)
        </div>`;

    const hcWarningBanner = this.draftHardcore
      ? `<div id="coop-hardcore-warning" class="coop-hardcore-banner">
          ⚠️ <b>Hardcore: 1 mạng chung</b> — ${escapeHtml(hcWarning || "Thành viên cấp thấp nên đứng lùi sau.")}
        </div>`
      : carrySuggest
        ? `<div class="coop-carry-hint">💡 Có người kéo cấp — bật <b>Hardcore (+35% EXP &amp; Drop)</b> để farm nhanh.</div>`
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
                  <span>· 🍗 ${escapeHtml(KHO_GA_SHISA_DEF.name)}: ${shisaPresent ? (shisaClaimed ? "✔ Đã nhận" : "✨ Nhấn [F]") : "Chưa có"}</span>
                </div>
              </div>
              <div class="coop-active-dungeon-actions">
                ${
                  shisaPresent && !shisaClaimed
                    ? `<button type="button" id="btn-dungeon-claim-shisa" class="px-btn sm good">🍗 Nhận [F]</button>`
                    : ""
                }
                ${
                  activeRun?.status === "active" && !isGuestLocked
                    ? `<button type="button" id="btn-dungeon-advance" class="px-btn sm primary">🚪 Phòng tiếp</button>`
                    : ""
                }
                <button type="button" id="btn-dungeon-exit" class="px-btn sm warn">↩ Rời map</button>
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
      <div class="section-hdr">🏰 HẦM NGỤC &amp; KÉO CẤP</div>
      <div class="coop-dungeon-panel">
        <div class="coop-dungeon-grid">
          <div class="coop-field">
            <label for="coop-dungeon-select">Hầm ngục</label>
            <select id="coop-dungeon-select" class="px-input" ${isGuestLocked ? "disabled" : ""}>${dungeonOptions}</select>
          </div>
          <div class="coop-field">
            <label for="coop-difficulty-select">Độ khó</label>
            <select id="coop-difficulty-select" class="px-input" ${isGuestLocked ? "disabled" : ""}>${diffOptions}</select>
          </div>
        </div>

        <div class="coop-dungeon-controls-row">
          <label class="coop-hc-toggle">
            <input type="checkbox" id="chk-dungeon-hardcore" ${this.draftHardcore ? "checked" : ""} ${isGuestLocked ? "disabled" : ""} />
            <span>☠ <b>Hardcore</b> (1 mạng · +35% EXP &amp; Drop)</span>
          </label>
          <div class="coop-dungeon-btns">
            <button type="button" id="btn-dungeon-carry-preset" class="px-btn sm" ${isGuestLocked ? "disabled" : ""} style="border-color:#ffe066;color:#ffe066">🎯 Gợi ý map</button>
            <button type="button" id="btn-dungeon-launch" class="px-btn sm good" ${!entryCheck.allowed || isGuestLocked ? "disabled aria-disabled=\"true\"" : ""}>
              ${!entryCheck.allowed ? `🔒 Cần LV.${entryCheck.requiredLevel}` : isGuestLocked ? "⏳ Chờ Host" : "⚔ Bắt đầu"}
            </button>
          </div>
        </div>

        ${lockBanner}
        ${hcWarningBanner}
        ${activeRunCard}

        <div class="coop-friend-bonus-box">
          <div class="coop-friend-bonus-hdr">
            <span>🤝 Bạn cùng phòng: <b style="color:#44ee88">+${friendBonusPct}% EXP</b> (${friendsInRoom} bạn · tối đa +30%)</span>
            <span class="coop-no-split-pill">⚔ EXP &amp; Vàng giữ 100%</span>
          </div>
          <div class="coop-friend-manage-row">
            <input id="coop-inp-friend-id" class="px-input" type="text" value="${escapeHtml(this.friendIdDraft)}" placeholder="Nhập ID bạn bè..." />
            <button type="button" id="btn-coop-add-friend" class="px-btn sm primary">+ Kết bạn</button>
          </div>
          ${friendChips ? `<div class="coop-friend-chips">${friendChips}</div>` : ""}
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
          <div class="coop-trade-meta">${escapeHtml(tier.recommendedTierLabel)} · ${tier.maxCapacity} người</div>
          <button type="button" class="px-btn sm ${isCurrent ? "good" : check.allowed ? "primary" : "disabled"}" data-enter-trade-lobby="${tier.id}" ${check.allowed ? "" : "disabled aria-disabled=\"true\""}>
            ${isCurrent ? "✓ Đang ở đây" : check.allowed ? "Vào sảnh" : `🔒 LV.${tier.minLevel}+`}
          </button>
        </div>
      `;
    }).join("");

    return `
      <div class="section-hdr">🏛 SẢNH GIAO DỊCH (${unlockedCount}/${TRADING_LOBBY_TIER_LIST.length})</div>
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
          <button id="btn-coop-act-cancel" type="button" class="px-btn sm warn">✕ Dừng</button>
        </div>
      `
      : "";

    const cards = COOP_ACTIVITY_CATALOG.map(
      (item) => `
        <button type="button" class="coop-activity-card" data-start-activity="${item.kind}">
          <div class="coop-act-hdr"><span>${item.icon}</span> <b>${escapeHtml(item.title)}</b></div>
          <div class="coop-act-desc">${escapeHtml(item.shortDesc)}</div>
          <div class="coop-act-scale">${partySize} người</div>
        </button>
      `
    ).join("");

    return `
      <div class="section-hdr">🧩 THỬ THÁCH TỔ ĐỘI (${partySize} NGƯỜI)</div>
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

  private _renderPublicRoomsSection(): string {
    const itemsHtml = this.publicRoomsLoading
      ? `<div class="coop-public-empty" style="font-size:12px;color:#9ba7c7;padding:8px 0">⏳ Đang tìm phòng công khai...</div>`
      : this.publicRoomsError
        ? `<div class="coop-public-empty" style="font-size:12px;color:#fda4af;padding:8px 0">⚠ ${escapeHtml(this.publicRoomsError)}</div>`
        : this.publicRooms.length === 0
          ? `<div class="coop-public-empty" style="font-size:12px;color:#9ba7c7;padding:8px 0">Hiện chưa có phòng công khai nào đang mở. Tick <b>Phòng Công Khai</b> khi tạo phòng để bạn bè vào nhanh!</div>`
          : `<div class="coop-public-list" style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
              ${this.publicRooms
                .map(
                  (r) => `
                  <div class="coop-member-card" style="padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px">
                    <div class="coop-member-left" style="gap:6px;flex-wrap:wrap">
                      <b style="color:#5ef2ff">${escapeHtml(r.roomCode)}</b>
                      <span style="color:#e2e8f0">👑 ${escapeHtml(r.hostName)}</span>
                      <span class="coop-role-pill guest">${r.memberCount}/${r.maxMembers}</span>
                      ${r.dungeonName ? `<span style="color:#fde047;font-size:12px">🏰 ${escapeHtml(r.dungeonName)}</span>` : ""}
                    </div>
                    <button type="button" class="px-btn sm primary" data-quick-join-room="${escapeHtml(r.roomCode)}" ${this.busy ? "disabled" : ""}>⚡ Vào nhanh</button>
                  </div>
                `
                )
                .join("")}
            </div>`;

    return `
      <div id="coop-public-rooms-section" class="coop-dungeon-panel" style="margin-top:10px;margin-bottom:10px">
        <div class="coop-friend-bonus-hdr" style="margin-bottom:4px">
          <span>🌐 <b>PHÒNG CÔNG KHAI ĐANG MỞ</b> (${this.publicRooms.length})</span>
          <button id="btn-coop-refresh-rooms" type="button" class="px-btn sm" ${this.publicRoomsLoading ? "disabled" : ""}>🔄 Tìm phòng</button>
        </div>
        <div id="coop-public-rooms-list">${itemsHtml}</div>
      </div>
    `;
  }

  private async _joinRoomByCode(code: string) {
    const clean = normalizeRoomCode(code);
    this.joinCodeDraft = clean;
    if (clean.length < 4) {
      this.game.coop.setErrorStatus("Mã phòng cần từ 4–8 ký tự.");
      this.render(true);
      this.bodyEl.querySelector<HTMLInputElement>("#coop-inp-code")?.focus();
      return;
    }
    this.game.coop.clearErrorStatus();
    const wasAtTitle = !this.game.running;
    this.busy = true;
    this.render(true);
    try {
      if (wasAtTitle) {
        this.game.startNewGame(this.game.player.classId, false);
        this.game.coopReturnModal = null;
        this.game.setModal("coop");
      }
      await this.game.joinCoopSession(clean);
      if (wasAtTitle) {
        this.game.setModal(null);
      }
    } catch {
      if (wasAtTitle) this.game.setModal("coop");
    } finally {
      this.busy = false;
      this.render(true);
    }
  }

  private _bindQuickJoinButtons() {
    this.bodyEl.querySelectorAll<HTMLElement>("[data-quick-join-room]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (this.busy) return;
        sfx.playUiClick();
        const code = normalizeRoomCode(btn.dataset.quickJoinRoom ?? "");
        if (!code) return;
        const nameInp = this.bodyEl.querySelector("#coop-inp-name") as HTMLInputElement | null;
        const wsInp = this.bodyEl.querySelector("#coop-inp-ws") as HTMLInputElement | null;
        if (nameInp) this._saveNickname(nameInp.value);
        if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
        this.game.coop.mode = "ws";
        await this._joinRoomByCode(code);
      });
    });
  }

  private async _refreshPublicRooms(explicitClick = true): Promise<void> {
    if (this.publicRoomsLoading) return;
    const coop = this.game.coop;
    if (isHttpsPublicPage() && !/^wss:\/\//i.test(coop.wsServerUrl)) {
      if (explicitClick) {
        this.publicRoomsError = "Trang HTTPS cần địa chỉ WebSocket dạng wss://.";
        this.render(true);
      }
      return;
    }
    this.publicRoomsLoading = true;
    this.publicRoomsError = "";
    if (!this._hasFocusedControl()) {
      this.render(true);
    }
    try {
      const rooms = await coop.listPublicRooms({ wsUrl: coop.wsServerUrl, timeoutMs: 3_000 });
      this.publicRooms = rooms;
    } catch (err) {
      this.publicRooms = [];
      if (explicitClick) {
        this.publicRoomsError =
          err instanceof Error ? err.message : "Không thể tải danh sách phòng công khai.";
      }
    } finally {
      this.publicRoomsLoading = false;
      if (!this.root.classList.contains("hidden") && !this.game.coop.isConnected) {
        if (this._hasFocusedControl()) {
          const listEl = this.bodyEl.querySelector<HTMLElement>("#coop-public-rooms-list");
          if (listEl) {
            const tmp = document.createElement("div");
            tmp.innerHTML = this._renderPublicRoomsSection();
            const nextList = tmp.querySelector("#coop-public-rooms-list");
            if (nextList) listEl.innerHTML = nextList.innerHTML;
            this._bindQuickJoinButtons();
            this.lastRenderSig = this._computeRenderSignature();
          }
        } else {
          this.render(true);
        }
      }
    }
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
        ? `<div id="coop-status-banner" class="coop-status-banner connecting">⏳ ${escapeHtml(coop.statusDetail || "Đang kết nối...")}</div>`
        : coop.status === "error"
          ? `<div id="coop-status-banner" class="coop-status-banner error">⚠ ${escapeHtml(coop.statusDetail)}</div>`
          : "";
    const netLabel = coop.mode === "webrtc" ? "🌐 Online" : "🖥 Server riêng";

    this.bodyEl.innerHTML = `
      ${statusHtml}

      <div class="coop-name-bar">
        <label class="coop-name-lbl" for="coop-inp-name">Tên${isNameLocked ? " 🔒" : ""}:</label>
        <input id="coop-inp-name" class="px-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" value="${escapeHtml(lockedDisplayName)}" ${isNameLocked ? 'readonly aria-readonly="true" style="opacity:0.85"' : ""} placeholder="Nhập tên..." />
        ${isNameLocked ? "" : '<button id="btn-coop-random-name" class="px-btn sm" type="button" title="Đặt tên ngẫu nhiên">🎲</button>'}
      </div>

      <details id="coop-adv-net" class="coop-adv-net" ${this.advNetOpen ? "open" : ""}>
        <summary>
          <span>⚙ Kết nối: <b>${netLabel}</b></span>
          <span class="coop-acc-chevron" aria-hidden="true"></span>
        </summary>
        <div class="coop-adv-net-body">
          <div class="coop-mode-tabs">
            <button type="button" class="px-btn sm ${coop.mode === "webrtc" ? "active primary" : ""}" data-coop-mode="webrtc">
              🌐 Online
            </button>
            <button type="button" class="px-btn sm ${coop.mode === "ws" ? "active primary" : ""}" data-coop-mode="ws">
              🖥 Server riêng (WS)
            </button>
          </div>
          ${
            coop.mode === "ws"
              ? `
                <div class="coop-field">
                  <label for="coop-inp-ws">URL WebSocket:</label>
                  <input id="coop-inp-ws" class="px-input" type="text" value="${escapeHtml(coop.wsServerUrl)}" placeholder="ws://127.0.0.1:8787 hoặc wss://..." />
                </div>
              `
              : ""
          }
        </div>
      </details>

      <div class="coop-split-cards">
        <div class="coop-action-card coop-card-host">
          <div class="coop-card-title" style="color:#44ee88">🌟 TẠO PHÒNG</div>
          <p>Mở phòng &amp; nhận mã mời (tối đa ${MAX_COOP_PLAYERS} người).</p>
          <label class="coop-ptt-toggle" style="margin:4px 0 8px;display:flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1">
            <input type="checkbox" id="chk-coop-public" ${this.draftIsPublic ? "checked" : ""} />
            <span>🌐 Phòng Công Khai (hiện để vào nhanh)</span>
          </label>
          <button id="btn-coop-host" type="button" class="px-btn good big" ${this.busy ? "disabled" : ""}>
            ${this.busy ? "⏳ ĐANG MỞ..." : "➕ TẠO PHÒNG"}
          </button>
        </div>

        <div class="coop-action-card coop-card-join">
          <div class="coop-card-title" style="color:#5ef2ff">🚀 VÀO PHÒNG</div>
          <p>Nhập mã phòng 4–8 ký tự để tham gia.</p>
          <div class="coop-join-row">
            <input id="coop-inp-code" class="px-input code-input" type="text" maxlength="8" value="${escapeHtml(this.joinCodeDraft)}" placeholder="VD: PX84K9" />
            <button id="btn-coop-join" type="button" class="px-btn primary big" ${this.busy ? "disabled" : ""}>
              ${this.busy ? "⏳ ĐANG VÀO..." : "VÀO PHÒNG"}
            </button>
          </div>
        </div>
      </div>

      ${this._renderPublicRoomsSection()}

      <details id="coop-sec-lobby-extras" class="coop-sub-accordion" ${this.lobbyExtrasOpen ? "open" : ""}>
        <summary>
          <span>🏰 Hầm ngục, Bạn bè &amp; Sảnh giao dịch</span>
          <span class="coop-acc-chevron" aria-hidden="true"></span>
        </summary>
        <div class="coop-acc-body">
          ${this._renderDungeonQuestSection()}
          ${this._renderTradingLobbiesSection()}
          ${this.game.running ? this._renderActivitiesSection(1) : ""}
        </div>
      </details>
    `;

    const advNetEl = this.bodyEl.querySelector<HTMLDetailsElement>("#coop-adv-net");
    advNetEl?.addEventListener("toggle", () => {
      this.advNetOpen = advNetEl.open;
    });
    const extrasEl = this.bodyEl.querySelector<HTMLDetailsElement>("#coop-sec-lobby-extras");
    extrasEl?.addEventListener("toggle", () => {
      this.lobbyExtrasOpen = extrasEl.open;
    });

    const nameInp = this.bodyEl.querySelector("#coop-inp-name") as HTMLInputElement | null;
    const wsInp = this.bodyEl.querySelector("#coop-inp-ws") as HTMLInputElement | null;
    const codeInp = this.bodyEl.querySelector("#coop-inp-code") as HTMLInputElement | null;
    const publicChk = this.bodyEl.querySelector("#chk-coop-public") as HTMLInputElement | null;

    publicChk?.addEventListener("change", () => {
      sfx.playUiClick();
      this.draftIsPublic = publicChk.checked;
      this.game.coop.publicRoom = this.draftIsPublic;
      if (
        this.draftIsPublic &&
        this.game.coop.mode === "webrtc" &&
        (getDedicatedServerApiBase() || getQueryWsOverride())
      ) {
        this.game.coop.mode = "ws";
        this.advNetOpen = !this._isShortViewport();
        this.render(true);
      }
    });

    codeInp?.addEventListener("input", () => {
      this.joinCodeDraft = normalizeRoomCode(codeInp.value);
      if (this.game.coop.status === "error") {
        this.game.coop.clearErrorStatus();
        this.bodyEl.querySelector(".coop-status-banner.error")?.remove();
      }
    });
    codeInp?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        this.bodyEl.querySelector<HTMLButtonElement>("#btn-coop-join")?.click();
      }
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
        if (nameInp && !this.game.isCharacterNameLocked()) this._saveNickname(nameInp.value);
        if (codeInp) this.joinCodeDraft = normalizeRoomCode(codeInp.value);
        this.game.coop.clearErrorStatus();
        this.game.coop.mode = (btn as HTMLElement).dataset.coopMode as CoopTransportMode;
        this.advNetOpen = true;
        this.render(true);
        if (this.game.coop.mode === "ws") {
          void this._refreshPublicRooms(false);
        }
      });
    });

    this.bodyEl.querySelector("#btn-coop-refresh-rooms")?.addEventListener("click", () => {
      sfx.playUiClick();
      if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
      void this._refreshPublicRooms(true);
    });

    this._bindQuickJoinButtons();

    this.bodyEl.querySelector("#btn-coop-host")?.addEventListener("click", async () => {
      if (this.busy) return;
      sfx.playUiClick();
      if (nameInp) this._saveNickname(nameInp.value);
      if (wsInp) this.game.coop.wsServerUrl = wsInp.value.trim();
      this.game.coop.publicRoom = Boolean(publicChk?.checked ?? this.draftIsPublic);
      this.game.coop.clearErrorStatus();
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
      await this._joinRoomByCode(rawCode);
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

    const myNameFx =
      NAMEPLATE_FX_CATALOG.find((n) => n.id === this.game.profile.nameplateFx) ?? NAMEPLATE_FX_CATALOG[0]!;
    const myNameColor = myNameFx.id === "classic" ? myCls.accent : myNameFx.previewColor;
    const myHonor = this.game.getHonorPoints();

    const memberRows = [
      `
        <div class="coop-member-card me">
          <div class="coop-member-left">
            <canvas class="coop-member-avatar" width="36" height="36" data-member-avatar="${escapeHtml(this.game.profile.avatarId)}" data-member-class="${p.classId}"></canvas>
            <span class="coop-role-pill ${coop.isHost ? "host" : "guest"}">${coop.isHost ? "👑 CHỦ PHÒNG" : "★ BẠN"}</span>
            <b style="color:${myNameColor}">${escapeHtml(myDisplayName)}</b>
            ${this.game.profile.tagname ? `<span class="coop-tagname-pill">#${escapeHtml(this.game.profile.tagname)}</span>` : ""}
            <span style="color:#9ba7c7;font-size:12px">${myCls.vnName} · LV.${p.level} · ★${myHonor}</span>
            ${myVoiceBadge}
          </div>
          <div class="coop-member-actions">
            <button id="btn-coop-my-profile" type="button" class="px-btn sm" data-touch-target style="color:#ffd166;border-color:#ffd166" title="Mở Hồ Sơ &amp; Chỉnh Danh Thiếp [C]">🪪 Hồ sơ [C]</button>
            <div data-live-hp="self" style="font-size:12px;color:#44ee88">HP ${Math.ceil(p.hp)}/${p.maxHp}</div>
          </div>
        </div>
      `,
      ...remotes.map((rp) => {
        const rCls = getClassDef(rp.snap.classId);
        const rNameFx =
          NAMEPLATE_FX_CATALOG.find((n) => n.id === (rp.snap.nameplateFx ?? "classic")) ?? NAMEPLATE_FX_CATALOG[0]!;
        const rNameColor = rNameFx.id === "classic" ? rCls.accent : rNameFx.previewColor;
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
              <canvas class="coop-member-avatar" width="36" height="36" data-member-avatar="${escapeHtml(rp.snap.avatarId ?? "auto")}" data-member-class="${rp.snap.classId}"></canvas>
              <span class="coop-role-pill ${rp.snap.isHost ? "host" : "guest"}">${rp.snap.isHost ? "👑 HOST" : "ĐỒNG ĐỘI"}</span>
              <b style="color:${rNameColor}">${escapeHtml(remoteDisplay)}</b>
              ${rp.snap.tagname ? `<span class="coop-tagname-pill">#${escapeHtml(rp.snap.tagname)}</span>` : ""}
              <span style="color:#9ba7c7;font-size:12px">${rCls.vnName} · LV.${rp.snap.level}${rp.snap.honorPoints ? ` · ★${rp.snap.honorPoints}` : ""}</span>
              ${isFriend ? `<span class="coop-friend-badge">⭐ +3% EXP</span>` : ""}
              ${peerVoiceBadge}
              ${rp.snap.aboutMe ? `<span class="coop-about-snippet">“${escapeHtml(rp.snap.aboutMe.slice(0, 56))}${rp.snap.aboutMe.length > 56 ? "…" : ""}”</span>` : ""}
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
              <button type="button" class="px-btn sm" data-touch-target data-inspect-peer="${escapeHtml(rp.snap.id)}" style="color:#ffd166;border-color:#ffd166" title="Xem Danh Thiếp &amp; Ấn Ký đồng đội">🪪 Hồ sơ</button>
              <button type="button" class="px-btn sm ${isFriend ? "good" : ""}" data-toggle-friend="${escapeHtml(rp.snap.id)}" title="Kết bạn (+3% EXP cùng phòng)">
                ${isFriend ? "✓ Bạn" : "⭐ Kết bạn"}
              </button>
              <span data-live-hp="${escapeHtml(rp.snap.id)}" style="font-size:12px;color:#44ee88">HP ${Math.ceil(rp.snap.hp)}/${rp.snap.maxHp}</span>
              <button type="button" class="px-btn sm primary" data-tp-peer="${escapeHtml(rp.snap.id)}">⚡ Tới ngay</button>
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

    const unlockedTradeCount = this.game.getUnlockedTradingLobbies().length;

    this.bodyEl.innerHTML = `
      <div class="coop-room-banner">
        <div>
          <div class="coop-room-meta">MÃ PHÒNG · ${coop.mode === "webrtc" ? "ONLINE" : "SERVER RIÊNG"}${coop.publicRoom ? " · 🌐 CÔNG KHAI" : ""} · ${totalCount}/${MAX_COOP_PLAYERS} NGƯỜI</div>
          <div class="coop-room-code-big">${escapeHtml(coop.roomCode)}</div>
        </div>
        <div class="coop-share-btns">
          <button id="btn-copy-code" type="button" class="px-btn sm good">📋 Copy mã</button>
          <button id="btn-share-link" type="button" class="px-btn sm primary">🔗 Link mời</button>
          <button id="btn-coop-ping" type="button" class="px-btn sm" style="border-color:#ffe066;color:#ffe066">📍 Tập hợp [T]</button>
          <button id="btn-coop-leave" type="button" class="px-btn sm warn">🚪 Rời phòng</button>
        </div>
      </div>

      ${this._renderVoiceBar()}

      <div class="section-hdr">👥 THÀNH VIÊN (${totalCount}/${MAX_COOP_PLAYERS})</div>
      <div class="coop-member-list">${memberRows}</div>

      ${this._renderDungeonQuestSection()}

      <details id="coop-sec-comm" class="coop-sub-accordion" ${this.commOpen ? "open" : ""}>
        <summary>
          <span>💬 Ping nhanh [T] &amp; Biểu cảm [Y]</span>
          <span class="coop-acc-chevron" aria-hidden="true"></span>
        </summary>
        <div class="coop-acc-body coop-comm-strips">
          <div><span class="coop-strip-lbl">📍 Ping [T]:</span> ${pingStrip}</div>
          <div><span class="coop-strip-lbl">😊 Biểu cảm [Y]:</span> ${emoteStrip}</div>
        </div>
      </details>

      <details id="coop-sec-conn-trade" class="coop-sub-accordion" ${this.connTradeOpen ? "open" : ""}>
        <summary>
          <span>🏛 Sảnh giao dịch (${unlockedTradeCount}/${TRADING_LOBBY_TIER_LIST.length})</span>
          <span class="coop-acc-chevron" aria-hidden="true"></span>
        </summary>
        <div class="coop-acc-body">
          ${this._renderTradingLobbiesSection()}
        </div>
      </details>

      <details id="coop-sec-conn-act" class="coop-sub-accordion" ${this.connActOpen || Boolean(this.game.coopActivities.state) ? "open" : ""}>
        <summary>
          <span>🧩 Thử thách tổ đội (${Math.max(1, totalCount)} người)</span>
          <span class="coop-acc-chevron" aria-hidden="true"></span>
        </summary>
        <div class="coop-acc-body">
          ${this._renderActivitiesSection(Math.max(1, totalCount))}
        </div>
      </details>
    `;

    this.bodyEl.querySelectorAll<HTMLCanvasElement>(".coop-member-avatar").forEach((cv) => {
      const avId = (cv.dataset.memberAvatar as ProfileAvatarId | undefined) ?? "auto";
      const clsId = (cv.dataset.memberClass as typeof p.classId | undefined) ?? p.classId;
      drawProfileAvatar(cv, avId, (targetCv) => {
        const ctx = targetCv.getContext("2d");
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = "#0e0c1a";
        ctx.fillRect(0, 0, targetCv.width, targetCv.height);
        try {
          const eq = clsId === p.classId ? this.game.inv.equipment : {};
          const baked = getOrBakePixelfxHero(clsId, eq, "idle", 0, 1, "down", 1.15);
          const dx = Math.round(targetCv.width / 2 - baked.anchorX);
          const dy = Math.round(targetCv.height - 4 - baked.anchorY);
          ctx.drawImage(baked.colorCanvas, dx, dy);
        } catch {
          ctx.fillStyle = getClassDef(clsId).accent;
          ctx.fillRect(10, 8, 16, 20);
        }
      });
    });

    this.bodyEl.querySelector("#btn-coop-my-profile")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal("hero_profile");
    });

    this.bodyEl.querySelectorAll<HTMLElement>("[data-inspect-peer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const pid = btn.dataset.inspectPeer;
        if (pid) this.game.openPeerProfile(pid);
      });
    });

    const commEl = this.bodyEl.querySelector<HTMLDetailsElement>("#coop-sec-comm");
    commEl?.addEventListener("toggle", () => {
      this.commOpen = commEl.open;
    });
    const tradeEl = this.bodyEl.querySelector<HTMLDetailsElement>("#coop-sec-conn-trade");
    tradeEl?.addEventListener("toggle", () => {
      this.connTradeOpen = tradeEl.open;
    });
    const actEl = this.bodyEl.querySelector<HTMLDetailsElement>("#coop-sec-conn-act");
    actEl?.addEventListener("toggle", () => {
      this.connActOpen = actEl.open;
    });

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
        this.game.uiToast("Đã sao chép Link Mời Co-op!", "epic");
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
