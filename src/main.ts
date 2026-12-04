import "@fontsource/vt323/400.css";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./ui/theme/pa1Theme.css";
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
import {
  applyUiFontScaleToDocument,
  gfxSettings,
  QUALITY_LABELS,
  type GfxSettings,
  type QualityTier,
  type UiFontScale,
} from "./data/gfxSettings";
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

async function bootstrap() {
  const pathLower = window.location.pathname.toLowerCase();
  const hashLower = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (
    window.location.pathname.endsWith("/dev/vfx") ||
    pathLower.endsWith("/dev/vfx") ||
    window.location.hash === "#/dev/vfx" ||
    hashLower.startsWith("#/dev/vfx?") ||
    params.get("dev") === "vfx"
  ) {
    const { mountVfxWorkbench } = await import("./dev/vfxWorkbench");
    await mountVfxWorkbench();
    return;
  }

  installRopeFrameAssets();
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

  // Pause Modal Controls + Persistent 16-bit Audio Settings
  const pauseVolSlider = document.getElementById("pause-vol-slider") as HTMLInputElement | null;
  const pauseVolVal = document.getElementById("pause-vol-val");
  const pauseMuteBtn = document.getElementById("btn-pause-mute");
  const syncPauseAudioUi = () => {
    const pct = sfx.muted ? 0 : Math.round(sfx.getVolume() * 100);
    if (pauseVolSlider) pauseVolSlider.value = String(Math.round(sfx.getVolume() * 100));
    if (pauseVolVal) pauseVolVal.textContent = sfx.muted ? "TẮT" : `${pct}%`;
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = sfx.muted ? "🔊 BẬT LẠI" : "🔇 TẮT TIẾNG";
    }
  };
  pauseVolSlider?.addEventListener("input", () => {
    sfx.unlock();
    const v = Number(pauseVolSlider.value) / 100;
    sfx.setVolume(v);
    sfx.playUiClick();
  });
  pauseMuteBtn?.addEventListener("click", () => {
    sfx.unlock();
    const m = sfx.toggleMute();
    if (!m) sfx.playUiClick();
  });
  sfx.onChange(syncPauseAudioUi);
  syncPauseAudioUi();

  // Pause Modal Graphics, Accessibility & UI Scale Controls (backed by gfxSettings)
  const pauseQualityVal = document.getElementById("pause-gfx-quality-val");
  const pauseQualityBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-gfx-quality]")
  );
  const pauseNoShakeBtn = document.getElementById("btn-pause-no-shake") as HTMLButtonElement | null;
  const pauseReduceFlashBtn = document.getElementById("btn-pause-reduce-flash") as HTMLButtonElement | null;
  const pauseReduceMotionBtn = document.getElementById("btn-pause-reduce-motion") as HTMLButtonElement | null;
  const pauseFontScaleVal = document.getElementById("pause-font-scale-val");
  const pauseFontScaleBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-ui-font-scale]")
  );

  const syncPauseGfxUi = (settings: Readonly<GfxSettings> = gfxSettings.get()) => {
    applyUiFontScaleToDocument(settings.uiFontScale);
    document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);

    if (pauseQualityVal) pauseQualityVal.textContent = QUALITY_LABELS[settings.quality];
    for (const btn of pauseQualityBtns) {
      const active = btn.dataset.gfxQuality === settings.quality;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    }

    const noShakeOn = !settings.screenShakeEnabled;
    if (pauseNoShakeBtn) {
      pauseNoShakeBtn.classList.toggle("active", noShakeOn);
      pauseNoShakeBtn.classList.toggle("is-on", noShakeOn);
      pauseNoShakeBtn.setAttribute("aria-pressed", String(noShakeOn));
      pauseNoShakeBtn.textContent = `Tắt Rung Màn Hình: ${noShakeOn ? "BẬT" : "TẮT"}`;
    }
    if (pauseReduceFlashBtn) {
      pauseReduceFlashBtn.classList.toggle("active", settings.reducedFlashEnabled);
      pauseReduceFlashBtn.classList.toggle("is-on", settings.reducedFlashEnabled);
      pauseReduceFlashBtn.setAttribute("aria-pressed", String(settings.reducedFlashEnabled));
      pauseReduceFlashBtn.textContent = `Giảm Chớp Sáng: ${settings.reducedFlashEnabled ? "BẬT" : "TẮT"}`;
    }
    if (pauseReduceMotionBtn) {
      pauseReduceMotionBtn.classList.toggle("active", settings.reducedMotion);
      pauseReduceMotionBtn.classList.toggle("is-on", settings.reducedMotion);
      pauseReduceMotionBtn.setAttribute("aria-pressed", String(settings.reducedMotion));
      pauseReduceMotionBtn.textContent = `Giảm Chuyển Động: ${settings.reducedMotion ? "BẬT" : "TẮT"}`;
    }

    if (pauseFontScaleVal) pauseFontScaleVal.textContent = `${Math.round(settings.uiFontScale * 100)}%`;
    for (const btn of pauseFontScaleBtns) {
      const scaleVal = Number(btn.dataset.uiFontScale);
      const active = Math.abs(scaleVal - settings.uiFontScale) < 0.01;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  };

  for (const btn of pauseQualityBtns) {
    btn.addEventListener("click", () => {
      sfx.playUiClick();
      const quality = btn.dataset.gfxQuality as QualityTier | undefined;
      if (quality) gfxSettings.set({ quality });
    });
  }
  pauseNoShakeBtn?.addEventListener("click", () => {
    sfx.playUiClick();
    const cur = gfxSettings.get();
    gfxSettings.set({ screenShakeEnabled: !cur.screenShakeEnabled });
  });
  pauseReduceFlashBtn?.addEventListener("click", () => {
    sfx.playUiClick();
    const cur = gfxSettings.get();
    gfxSettings.set({ reducedFlashEnabled: !cur.reducedFlashEnabled });
  });
  pauseReduceMotionBtn?.addEventListener("click", () => {
    sfx.playUiClick();
    const cur = gfxSettings.get();
    gfxSettings.set({ reducedMotion: !cur.reducedMotion });
  });
  for (const btn of pauseFontScaleBtns) {
    btn.addEventListener("click", () => {
      sfx.playUiClick();
      const raw = Number(btn.dataset.uiFontScale);
      const nextScale: UiFontScale = raw === 1.25 ? 1.25 : raw === 1.12 ? 1.12 : 1;
      gfxSettings.set({ uiFontScale: nextScale });
    });
  }

  gfxSettings.onChange((next) => syncPauseGfxUi(next));
  syncPauseGfxUi(gfxSettings.get());

  document.getElementById("btn-pause-resume")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.setModal(null);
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
    game.setModal("home");
  });
  document.getElementById("btn-pause-reset")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.saveSys.clear();
    game.running = false;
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

window.addEventListener("DOMContentLoaded", () => {
  void bootstrap().catch((err) => console.error("Failed to bootstrap PIXTEL", err));
});
