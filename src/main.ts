import "@fontsource-variable/pixelify-sans";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./ui/pixelUiKit.css";
import "./ui/hudPreGameRedesign.css";
import "./ui/modalsRedesign.css";
import { applyUiFontScale, loadUiFontScale, type UiFontScalePreset } from "./utils/typography";
import { PixTelOpenWorldGame, type ModalId } from "./game";
import { HomeScreenUI } from "./ui/HomeScreen";
import { ClassSelectUI } from "./ui/ClassSelect";
import { HudUI } from "./ui/HUD";
import { MobileTouchUI } from "./ui/MobileTouchUI";
import { ChatPanelUI } from "./ui/ChatPanel";
import { ItemReviewTooltip } from "./ui/ItemReviewTooltip";
import { normalizeRoomCode } from "./net/protocol";
import { installRopeFrameAssets } from "./graphics/ropeFrame";
import { sfx } from "./audio/chiptuneSynth";
import { bgm } from "./audio/bgmSequencer";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "./utils/playerName";
import type { CutsceneModalUI, CutscenePlayPayload } from "./ui/CutsceneModal";
import type { CoopModalUI } from "./ui/CoopModal";
import type { DialogueModalUI } from "./ui/DialogueModal";
import type { ForgeModalUI } from "./ui/ForgeModal";
import type { GachaModalUI } from "./ui/GachaModal";
import type { InventoryModalUI } from "./ui/InventoryModal";
import type { QuestJournalModalUI } from "./ui/QuestJournalModal";
import type { StorageChestModalUI } from "./ui/StorageChestModal";
import type { TutorialModalUI, TutorialTabId } from "./ui/TutorialModal";
import type { WorldMapModalUI } from "./ui/WorldMapModal";
import type { GuildTabId } from "./ui/GuildModal";
import type { GuildModalController, TradeModalController } from "./ui/tradeGuildController";
import type {
  AttendanceModalController,
  EventModalController,
  MailboxModalController,
} from "./ui/liveOpsController";

function bootstrap() {
  installRopeFrameAssets();
  let activeFontPreset: UiFontScalePreset = applyUiFontScale(loadUiFontScale()).preset;
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const pauseModal = document.getElementById("modal-pause")!;
  const victoryModal = document.getElementById("modal-victory")!;

  let homeScreen: HomeScreenUI;
  let classSelect: ClassSelectUI;
  let cutsceneModal: CutsceneModalUI;
  let hud: HudUI;
  let dialogue: DialogueModalUI;
  let inventory: InventoryModalUI;
  let stashModal: StorageChestModalUI;
  let forge: ForgeModalUI;
  let gachaModal: GachaModalUI;
  let worldMap: WorldMapModalUI;
  let journal: QuestJournalModalUI;
  let tutorial: TutorialModalUI;
  let coopModal: CoopModalUI;
  let tradeController: TradeModalController;
  let guildController: GuildModalController;
  let mailboxController: MailboxModalController;
  let attendanceController: AttendanceModalController;
  let eventController: EventModalController;
  let mobileTouch: MobileTouchUI;
  let itemTooltip: ItemReviewTooltip;
  let chatPanel: ChatPanelUI;
  let pendingRoomInvite: string | null = null;
  let modalRequestId = 0;

  const game = new PixTelOpenWorldGame(canvas, {
    onHudUpdate: () => {
      hud?.update();
      mobileTouch?.update();
      chatPanel?.refreshConnection();
      if (game.activeModal === "coop" && game.coop.isConnected) {
        coopModal?.render();
      }
      if (game.activeModal === "trade") {
        tradeController?.refresh();
      } else if (game.activeModal === "guild") {
        guildController?.refresh();
      } else if (game.activeModal === "mailbox") {
        mailboxController?.refresh();
      } else if (game.activeModal === "attendance") {
        attendanceController?.refresh();
      } else if (game.activeModal === "events") {
        eventController?.refresh();
      }
    },
    onToast: (msg, tone) => hud?.toast(msg, tone),
    onModalChange: async (modal: ModalId, payload?: unknown) => {
      const requestId = ++modalRequestId;
      itemTooltip?.hide();
      homeScreen?.hide();
      classSelect?.hide();
      cutsceneModal?.hide();
      dialogue?.hide();
      inventory?.hide();
      stashModal?.hide();
      forge?.hide();
      gachaModal?.hide();
      worldMap?.hide();
      journal?.hide();
      tutorial?.hide();
      coopModal?.hide();
      tradeController?.hide();
      guildController?.hide();
      mailboxController?.hide();
      attendanceController?.hide();
      eventController?.hide();
      pauseModal.classList.add("hidden");

      const hideHud = modal === "home" || modal === "class_select" || modal === "cutscene";
      hud?.setVisible(game.running && !hideHud);
      mobileTouch?.update();

      try {
        if (modal === "home") {
          homeScreen.show();
        } else if (modal === "class_select") {
          const switching = Boolean((payload as { switching?: boolean } | undefined)?.switching);
          classSelect.show(switching);
        } else if (modal === "cutscene") {
          const { CutsceneModalUI } = await import("./ui/CutsceneModal");
          if (requestId !== modalRequestId) return;
          cutsceneModal ??= new CutsceneModalUI(game);
          cutsceneModal.show(payload as CutscenePlayPayload | undefined);
        } else if (modal === "dialogue") {
          const { DialogueModalUI } = await import("./ui/DialogueModal");
          if (requestId !== modalRequestId) return;
          dialogue ??= new DialogueModalUI(game);
          const npcId = (payload as { npcId?: string } | undefined)?.npcId ?? "npc_elder";
          dialogue.show(npcId);
        } else if (modal === "inventory") {
          const { InventoryModalUI } = await import("./ui/InventoryModal");
          if (requestId !== modalRequestId) return;
          inventory ??= new InventoryModalUI(game);
          inventory.show(payload as { quickSell?: boolean } | undefined);
        } else if (modal === "stash") {
          const { StorageChestModalUI } = await import("./ui/StorageChestModal");
          if (requestId !== modalRequestId) return;
          stashModal ??= new StorageChestModalUI(game);
          stashModal.show();
        } else if (modal === "forge") {
          const { ForgeModalUI } = await import("./ui/ForgeModal");
          if (requestId !== modalRequestId) return;
          forge ??= new ForgeModalUI(game);
          forge.show();
        } else if (modal === "gacha") {
          const { GachaModalUI } = await import("./ui/GachaModal");
          if (requestId !== modalRequestId) return;
          gachaModal ??= new GachaModalUI(game);
          gachaModal.show();
        } else if (modal === "world_map") {
          const { WorldMapModalUI } = await import("./ui/WorldMapModal");
          if (requestId !== modalRequestId) return;
          worldMap ??= new WorldMapModalUI(game);
          worldMap.show();
        } else if (modal === "journal") {
          const { QuestJournalModalUI } = await import("./ui/QuestJournalModal");
          if (requestId !== modalRequestId) return;
          journal ??= new QuestJournalModalUI(game);
          journal.show(payload as { tab?: "quests" | "lore" | "cutscenes"; loreId?: string } | undefined);
        } else if (modal === "tutorial") {
          const { TutorialModalUI } = await import("./ui/TutorialModal");
          if (requestId !== modalRequestId) return;
          tutorial ??= new TutorialModalUI(game);
          const initTab = (payload as { tab?: TutorialTabId } | undefined)?.tab;
          tutorial.show(initTab);
        } else if (modal === "coop") {
          const { CoopModalUI } = await import("./ui/CoopModal");
          if (requestId !== modalRequestId) return;
          coopModal ??= new CoopModalUI(game);
          if (pendingRoomInvite) coopModal.setDraftCode(pendingRoomInvite);
          const code = (payload as { code?: string } | undefined)?.code;
          coopModal.show(code);
        } else if (modal === "trade") {
          const { TradeModalController } = await import("./ui/tradeGuildController");
          if (requestId !== modalRequestId) return;
          tradeController ??= new TradeModalController(game);
          tradeController.show();
        } else if (modal === "guild") {
          const { GuildModalController } = await import("./ui/tradeGuildController");
          if (requestId !== modalRequestId) return;
          guildController ??= new GuildModalController(game);
          const initTab = (payload as { tab?: GuildTabId } | undefined)?.tab;
          guildController.show(initTab);
        } else if (modal === "mailbox") {
          const { MailboxModalController } = await import("./ui/liveOpsController");
          if (requestId !== modalRequestId) return;
          mailboxController ??= new MailboxModalController(game);
          mailboxController.show();
        } else if (modal === "attendance") {
          const { AttendanceModalController } = await import("./ui/liveOpsController");
          if (requestId !== modalRequestId) return;
          attendanceController ??= new AttendanceModalController(game);
          attendanceController.show();
        } else if (modal === "events") {
          const { EventModalController } = await import("./ui/liveOpsController");
          if (requestId !== modalRequestId) return;
          eventController ??= new EventModalController(game);
          eventController.show();
        } else if (modal === "pause") {
          pauseModal.classList.remove("hidden");
        }
      } catch (error) {
        if (requestId === modalRequestId) {
          console.error(`Failed to load the ${modal} screen`, error);
          hud?.toast("Không thể tải giao diện này. Vui lòng thử lại.", "warn");
        }
      }
    },
    onBossVictory: (worldBoss: boolean, bossName: string) => {
      if (worldBoss) {
        const heroName = sanitizePlayerName(game.player.name || game.pendingPlayerName, DEFAULT_HERO_NAME);
        document.getElementById("victory-title")!.textContent =
          `BẢN GIAO HƯỞNG THẤT SẮC — ${heroName.toUpperCase()} ĐÃ THANH TẨY THE ERASER!`;
        document.getElementById("victory-desc")!.textContent =
          `Giao thức xóa sổ của Kiến Trúc Sư Vaelor đã khép lại trong bình yên, trả lại bầu trời 16-bit rực rỡ cho Aethel-16! Bạn có thể tiếp tục khám phá toàn bộ Bia Ký, xem lại Phim Cốt Truyện [J], mở đủ 9 Trụ Sắc Màu và thức tỉnh thần khí +10.`;
        document.getElementById("victory-stats")!.textContent =
          `${heroName} · LV.${game.player.level} · Hạ gục: ${game.stats.kills} · Phản ứng: ${game.stats.reactionsTriggered ?? 0} · Bia Ký: ${game.discoveredLore.size}/8 · Màu khôi phục: ${game.colorSys.getProgressPct()}%`;
        victoryModal.classList.remove("hidden");
      } else {
        hud.toast(`ĐÃ GIẢI THOÁT THỦ LĨNH ${bossName}! Kiểm tra chiến lợi phẩm & về gặp Trưởng Làng Elian!`, "epic");
      }
    },
    onGatewayStatus: (status, detail) => chatPanel?.setConnection(status, detail),
    onGatewayReady: (_server, _mapId, messages) => chatPanel?.receiveHistory(messages),
    onGatewayChat: (message) => chatPanel?.receiveMessage(message),
    onPartyChat: (message) => chatPanel?.receivePartyMessage(message.senderName, message.text, message.sentAt),
    onGatewayError: (message) => chatPanel?.showSystemMessage(message),
    onTradeInvite: () => {
      void import("./ui/tradeGuildController").then(({ TradeModalController }) => {
        tradeController ??= new TradeModalController(game);
        tradeController.refresh();
      });
    },
    onTradeGuildStateChange: () => {
      tradeController?.refresh();
      if (game.activeModal === "guild") {
        guildController?.refresh();
      }
    },
    onLiveOpsStateChange: () => {
      mailboxController?.refresh();
      attendanceController?.refresh();
      eventController?.refresh();
    },
    onGuildEvent: () => {
      if (game.activeModal === "guild" && guildController) {
        void guildController.reloadGuildData();
      }
    },
  });

  homeScreen = new HomeScreenUI(game);
  chatPanel = new ChatPanelUI(game);
  chatPanel.refreshConnection();
  classSelect = new ClassSelectUI(game);
  hud = new HudUI(game);
  mobileTouch = new MobileTouchUI(game);
  itemTooltip = new ItemReviewTooltip(game);

  hud.onToggleTouch = () => {
    mobileTouch.toggleMobileOverlay();
    hud.toast(
      game.mobileMode
        ? "📱 Đã bật giao diện cảm ứng Mobile (Twin-Stick + Tự Ngắm Thông Minh)!"
        : "🖥 Đã tắt giao diện cảm ứng Mobile.",
      "info"
    );
  };

  // URL Invite Link (?room=CODE & optional ?ws=ws://...)
  const params = new URLSearchParams(window.location.search);
  const wsParam = params.get("ws");
  if (wsParam) {
    game.coop.mode = "ws";
    game.coop.wsServerUrl = wsParam;
  }
  const roomParam = params.get("room");
  if (roomParam) {
    const cleanCode = normalizeRoomCode(roomParam);
    if (cleanCode) {
      pendingRoomInvite = cleanCode;
      homeScreen.setPendingRoomInvite(cleanCode);
      classSelect.setPendingRoomInvite(cleanCode);
    }
  }

  // Pause Modal Controls + Persistent 16-bit Audio Settings (SFX + BGM)
  const pauseVolSlider = document.getElementById("pause-vol-slider") as HTMLInputElement | null;
  const pauseVolVal = document.getElementById("pause-vol-val");
  const pauseMuteBtn = document.getElementById("btn-pause-mute");
  const pauseBgmSlider = document.getElementById("pause-bgm-slider") as HTMLInputElement | null;
  const pauseBgmVal = document.getElementById("pause-bgm-val");
  const pauseBgmMuteBtn = document.getElementById("btn-pause-bgm-mute");

  const syncPauseAudioUi = () => {
    const pct = sfx.muted ? 0 : Math.round(sfx.getVolume() * 100);
    if (pauseVolSlider) pauseVolSlider.value = String(Math.round(sfx.getVolume() * 100));
    if (pauseVolVal) pauseVolVal.textContent = sfx.muted ? "TẮT" : `${pct}%`;
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = sfx.muted ? "🔊 BẬT LẠI" : "🔇 TẮT TIẾNG";
    }
    const bgmPct = bgm.isMuted() ? 0 : Math.round(bgm.getVolume() * 100);
    if (pauseBgmSlider) pauseBgmSlider.value = String(Math.round(bgm.getVolume() * 100));
    if (pauseBgmVal) pauseBgmVal.textContent = bgm.isMuted() ? "TẮT" : `${bgmPct}%`;
    if (pauseBgmMuteBtn) {
      pauseBgmMuteBtn.textContent = bgm.isMuted() ? "🎵 BẬT BGM" : "🔇 TẮT BGM";
    }
  };
  const unlockAudioOnGesture = () => {
    sfx.unlock();
    bgm.unlock();
  };
  window.addEventListener("pointerdown", unlockAudioOnGesture, { capture: true, passive: true });
  window.addEventListener("touchstart", unlockAudioOnGesture, { capture: true, passive: true });
  window.addEventListener("mousedown", unlockAudioOnGesture, { capture: true, passive: true });
  window.addEventListener("keydown", unlockAudioOnGesture, { capture: true, passive: true });

  pauseVolSlider?.addEventListener("input", () => {
    sfx.unlock();
    bgm.unlock();
    const v = Number(pauseVolSlider.value) / 100;
    sfx.setVolume(v);
    sfx.playUiClick();
  });
  pauseMuteBtn?.addEventListener("click", () => {
    sfx.unlock();
    bgm.unlock();
    const m = sfx.toggleMute();
    if (!m) sfx.playUiClick();
  });
  pauseBgmSlider?.addEventListener("input", () => {
    sfx.unlock();
    bgm.unlock();
    bgm.setVolume(Number(pauseBgmSlider.value) / 100);
  });
  pauseBgmMuteBtn?.addEventListener("click", () => {
    sfx.unlock();
    bgm.unlock();
    bgm.toggleMute();
    sfx.playUiClick();
  });
  sfx.onChange(syncPauseAudioUi);
  bgm.onChange(syncPauseAudioUi);
  syncPauseAudioUi();

  const fontScaleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-font-scale-btn]"));
  const pauseFontVal = document.getElementById("pause-font-val");
  const FONT_SCALE_LABELS: Record<UiFontScalePreset, string> = {
    sm: "Nhỏ (100%)",
    md: "Vừa (115%)",
    lg: "Lớn (130%)",
  };
  const syncPauseFontUi = () => {
    for (const btn of fontScaleButtons) {
      const val = btn.dataset.fontScaleBtn as UiFontScalePreset | undefined;
      const selected = val === activeFontPreset;
      btn.classList.toggle("active", selected);
      btn.classList.toggle("primary", selected);
      btn.setAttribute("aria-pressed", selected ? "true" : "false");
    }
    if (pauseFontVal) pauseFontVal.textContent = FONT_SCALE_LABELS[activeFontPreset];
  };
  for (const btn of fontScaleButtons) {
    btn.addEventListener("click", () => {
      const next = (btn.dataset.fontScaleBtn as UiFontScalePreset | undefined) ?? "sm";
      activeFontPreset = applyUiFontScale(next).preset;
      sfx.playUiClick();
      syncPauseFontUi();
    });
  }
  syncPauseFontUi();

  // Pause Modal Camera Zoom / Auto-Resolution Controls (Live Preview)
  const pauseCamRes = document.getElementById("pause-cam-res");
  const pauseCamSlider = document.getElementById("pause-cam-slider") as HTMLInputElement | null;
  const pauseCamTiles = document.getElementById("pause-cam-tiles");
  const pauseCamAutoBtn = document.getElementById("btn-pause-cam-auto");
  const pauseCamPresetBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-cam-preset]")
  );
  const syncPauseCameraUi = () => {
    const info = game.getCameraInfo();
    if (pauseCamRes) {
      pauseCamRes.textContent = `${info.profile.label} · ${info.zoom.toFixed(2)}x`;
    }
    if (pauseCamSlider) {
      pauseCamSlider.min = String(info.minZoom);
      pauseCamSlider.max = String(info.maxZoom);
      pauseCamSlider.value = info.zoom.toFixed(2);
    }
    if (pauseCamTiles) {
      const modeTag =
        info.mode === "auto"
          ? "Tự động"
          : info.mode === "close"
            ? "Gần"
            : info.mode === "balanced"
              ? "Cân bằng"
              : info.mode === "wide"
                ? "Xa & Rộng"
                : "Tùy chỉnh";
      pauseCamTiles.textContent = `${Math.round(info.tilesX)}×${Math.round(info.tilesY)} ô · ${modeTag}`;
    }
    for (const btn of pauseCamPresetBtns) {
      const preset = btn.dataset.camPreset;
      btn.classList.toggle("active", preset === info.mode);
    }
  };
  for (const btn of pauseCamPresetBtns) {
    btn.addEventListener("click", () => {
      sfx.playUiClick();
      const preset = btn.dataset.camPreset as "auto" | "close" | "balanced" | "wide" | undefined;
      if (preset) game.setCameraPreset(preset);
    });
  }
  pauseCamSlider?.addEventListener("input", () => {
    const z = Number(pauseCamSlider.value);
    if (Number.isFinite(z)) {
      game.setCameraZoom(z);
    }
  });
  pauseCamAutoBtn?.addEventListener("click", () => {
    sfx.playUiClick();
    game.resetCameraAuto();
  });
  game.onCameraChange(syncPauseCameraUi);
  syncPauseCameraUi();

  document.getElementById("btn-pause-resume")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.setModal(null);
  });
  document.getElementById("btn-pause-mailbox")?.addEventListener("click", () => {
    game.toggleModal("mailbox");
  });
  document.getElementById("btn-pause-coop")?.addEventListener("click", () => {
    game.toggleModal("coop");
  });
  document.getElementById("btn-pause-help")?.addEventListener("click", () => {
    game.toggleModal("tutorial");
  });
  document.getElementById("btn-pause-save")!.addEventListener("click", () => {
    game.saveGame(true);
  });
  document.getElementById("btn-pause-title")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.saveGame(false);
    game.running = false;
    bgm.stop();
    game.setModal("home");
  });
  document.getElementById("btn-pause-reset")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.saveSys.clear();
    game.running = false;
    bgm.stop();
    game.setModal("home");
    hud.toast("Đã xóa file Save cũ. Hãy đặt tên & chọn Class để bắt đầu hành trình mới!", "warn");
  });

  // Victory Modal Continue Exploring Button
  document.getElementById("btn-victory-continue")!.addEventListener("click", () => {
    sfx.playUiClick();
    victoryModal.classList.add("hidden");
  });

  // Register PWA Service Worker for Mobile Home Screen / Offline Asset Caching
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Expose light debug handle for Playwright/DevTools inspection if needed
  (window as unknown as { __pixtel?: PixTelOpenWorldGame }).__pixtel = game;

  const demoParam = params.get("demo");
  if (demoParam === "v31") {
    const openParam = params.get("open");
    const openModal: "inventory" | "forge" | null =
      openParam === "forge" ? "forge" : openParam === "none" ? null : "inventory";
    game.startV31DemoShowcase(openModal);
  } else {
    // Boot into the dedicated Home Screen (Player Name -> Class Select -> Start + Intro Cutscene)
    game.setModal("home");
  }
  mobileTouch.update();
  game.startLoop();
}

window.addEventListener("DOMContentLoaded", bootstrap);
