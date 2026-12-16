import "@fontsource-variable/pixelify-sans";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/500.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "./ui/pixelUiKit.css";
import "./ui/pixelCoreKit.css";
import "./ui/hudPreGameRedesign.css";
import "./ui/modalsRedesign.css";
import { initPixelUiCore } from "./ui/pixelCoreKit";
import { applyUiFontScale, loadUiFontScale, type UiFontScalePreset } from "./utils/typography";
import { handleAsyncModalLoadFailure } from "./utils/modalErrorRecovery";
import { PixTelOpenWorldGame, type ModalId } from "./game";
import type { HomeScreenUI } from "./ui/HomeScreen";
import type { ClassSelectMode, ClassSelectUI, OnboardingClassSelectDeps } from "./ui/ClassSelect";
import { HudUI } from "./ui/HUD";
import { MobileTouchUI } from "./ui/MobileTouchUI";
import { ChatPanelUI } from "./ui/ChatPanel";
import { ItemReviewTooltip } from "./ui/ItemReviewTooltip";
import { normalizeRoomCode } from "./net/protocol";
import { installRopeFrameAssets } from "./graphics/ropeFrame";
import { sfx } from "./audio/chiptuneSynth";
import { bgm } from "./audio/bgmSequencer";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "./utils/playerName";
import {
  EXPLICIT_API_BASE,
  EXPLICIT_WS_BASE,
  SUPABASE_FUNCTIONS_API_BASE,
  getRuntimeApiOverride,
  isHttpsPublicPage,
  isLoopbackEndpointUrl,
  validateWsOverrideUrl,
} from "./config/api";
import { isOnboardingEnabled, RENAME_TICKET_ITEM_ID } from "./config/onboarding";
import {
  LOCAL_OFFLINE_SERVER_ID,
  ONLINE_SERVER_ID,
  fetchAvailableServers,
  getDefaultServers,
} from "./data/servers";
import { VI } from "./i18n/vi";
import { AccountClient } from "./net/accountClient";
import { AuthError, type AuthApi, type AuthSession, type CharacterProfile, type ServerInfo } from "./net/authApi";
import { HttpCloudSaveProvider, type AccessTokenProvider } from "./net/cloudSaveClient";
import { GameGatewayClient } from "./net/gameGatewayClient";
import { LocalAuthApi } from "./net/localAuthApi";
import { MailboxClient } from "./net/mailboxClient";
import { RemoteAuthApi } from "./net/remoteAuthApi";
import { SupabaseCloudAuthApi } from "./net/supabaseCloudAuthApi";
import { SessionStore } from "./systems/sessionStore";
import { toCharacterNameUniqueKey, validateCharacterName } from "./systems/validators";
import { FlowController } from "./ui/flow";
import { LoginScreenUI } from "./ui/LoginScreen";
import type { AuthModalOpenOptions, AuthModalUI } from "./ui/AuthModal";
import type { RenameModalUI } from "./ui/RenameModal";
import type { HeroProfileModalUI } from "./ui/HeroProfileModal";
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
  initPixelUiCore();
  let activeFontPreset: UiFontScalePreset = applyUiFontScale(loadUiFontScale()).preset;
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const pauseModal = document.getElementById("modal-pause")!;
  const victoryModal = document.getElementById("modal-victory")!;

  let homeScreen: HomeScreenUI | null = null;
  let homeScreenPromise: Promise<HomeScreenUI> | null = null;
  let classSelect: ClassSelectUI | null = null;
  let classSelectPromise: Promise<ClassSelectUI> | null = null;
  let classSelectOnboardingDeps: OnboardingClassSelectDeps | null = null;
  let loginScreen: LoginScreenUI | null = null;
  let authModal: AuthModalUI | null = null;
  let openAuthModal: ((opts?: AuthModalOpenOptions) => Promise<void>) | null = null;
  let renameModal: RenameModalUI | null = null;
  let renameModalPromise: Promise<RenameModalUI> | null = null;
  let heroProfileModal: HeroProfileModalUI | null = null;
  let activeGetAuthApi: (() => AuthApi) | null = null;
  let sessionStore: SessionStore | null = null;
  let flow: FlowController | null = null;
  let activeCreateMode: ClassSelectMode = "create";
  let pendingLinkPrevScope: string | null = null;
  const authApiCache = new Map<string, AuthApi>();
  let availableServersCache: ServerInfo[] = getDefaultServers();

  const syncPauseOnboardingBtns = () => {
    const sess = sessionStore?.getSession() ?? null;
    const isGuest = onboardingActive ? sess?.kind === "guest" : game.saveSys.isGuestMode;
    document.getElementById("btn-pause-link-email")?.classList.toggle("hidden", !isGuest);
  };
  const params = new URLSearchParams(window.location.search);
  const demoParam = params.get("demo");
  const cinemaParam = (params.get("cinema") ?? "").toLowerCase();
  const cinemaMode = cinemaParam === "1" || cinemaParam === "true";
  if (cinemaMode) {
    document.body.classList.add("cinema-mode");
  }
  const onboardingActive = isOnboardingEnabled() && demoParam !== "v31";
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

  const buildRenameAuthAdapter = (): AuthApi => {
    const baseApi = activeGetAuthApi?.();
    const serverFallbackId = baseApi?.serverId ?? LOCAL_OFFLINE_SERVER_ID;
    return {
      serverId: serverFallbackId,
      kind: baseApi?.kind ?? "local",
      register: (...args) =>
        baseApi ? baseApi.register(...args) : Promise.reject(new AuthError("UNAUTHORIZED")),
      login: (...args) =>
        baseApi ? baseApi.login(...args) : Promise.reject(new AuthError("UNAUTHORIZED")),
      guestLogin: (...args) =>
        baseApi ? baseApi.guestLogin(...args) : Promise.reject(new AuthError("UNAUTHORIZED")),
      linkEmail: (...args) =>
        baseApi ? baseApi.linkEmail(...args) : Promise.reject(new AuthError("NOT_GUEST")),
      logout: () => (baseApi ? baseApi.logout() : Promise.resolve()),
      refresh: () =>
        baseApi ? baseApi.refresh() : Promise.reject(new AuthError("SESSION_EXPIRED")),
      getServers: () => (baseApi ? baseApi.getServers() : Promise.resolve(getDefaultServers())),
      checkName: async (name, signal) => {
        if (baseApi) return baseApi.checkName(name, signal);
        const res = validateCharacterName(name);
        return res.ok ? { ok: true } : { ok: false, reason: res.code };
      },
      getCharacter: (signal) => baseApi?.getCharacter?.(signal) ?? Promise.resolve(null),
      createCharacter: (payload) =>
        baseApi ? baseApi.createCharacter(payload) : Promise.reject(new AuthError("UNAUTHORIZED")),
      renameCharacter: async (newName, ticketItemId) => {
        if (baseApi) {
          try {
            return await baseApi.renameCharacter(newName, ticketItemId);
          } catch (err) {
            const missingCharProfile =
              err instanceof AuthError && err.code === "UNAUTHORIZED" && game.running && Boolean(game.player);
            if (!missingCharProfile) throw err;
          }
        }
        if (ticketItemId !== RENAME_TICKET_ITEM_ID || !game.inv.consumeItem(RENAME_TICKET_ITEM_ID, 1)) {
          throw new AuthError("MISSING_RENAME_TICKET");
        }
        const local = validateCharacterName(newName);
        if (!local.ok) {
          game.inv.addItem(RENAME_TICKET_ITEM_ID, 1, 0);
          throw new AuthError("INVALID_NAME");
        }
        const now = Date.now();
        return {
          accountId: game.activeAccountId ?? "local",
          serverId: serverFallbackId,
          name: local.normalized,
          nameUniqueKey: local.uniqueKey,
          nameLocked: true,
          nameChangeCount: (game.characterMeta?.nameChangeCount ?? 0) + 1,
          classId: game.player.classId,
          appearance: { gender: game.player.gender ?? game.pendingGender },
          createdAt: game.characterMeta?.createdAt ?? now,
          updatedAt: now,
        };
      },
    };
  };

  const ensureRenameModal = (): Promise<RenameModalUI> => {
    if (renameModal) return Promise.resolve(renameModal);
    renameModalPromise ??= import("./ui/RenameModal")
      .then(({ RenameModalUI }) => {
        if (!renameModal) {
          renameModal = new RenameModalUI(game, buildRenameAuthAdapter, () => {
            if (game.activeModal === "inventory") inventory?.render();
            if (game.activeModal === "hero_profile") heroProfileModal?.render();
            hud?.update();
            syncPauseOnboardingBtns();
          });
        }
        return renameModal;
      })
      .catch((err) => {
        renameModalPromise = null;
        throw err;
      });
    return renameModalPromise;
  };

  let renameModalReqId = 0;
  const openCharacterRenameModal = () => {
    const reqId = ++renameModalReqId;
    void ensureRenameModal()
      .then((modal) => {
        if (reqId !== renameModalReqId) return;
        modal.open();
      })
      .catch((error) => {
        console.error("Failed to load rename modal", error);
        hud?.toast("Không thể tải hộp thoại đổi tên. Vui lòng thử lại.", "warn");
      });
  };

  const ensureHomeScreen = (): Promise<HomeScreenUI> => {
    if (homeScreen) return Promise.resolve(homeScreen);
    homeScreenPromise ??= import("./ui/HomeScreen")
      .then(({ HomeScreenUI }) => {
        if (!homeScreen) {
          const instance = new HomeScreenUI(game, { onboardingManaged: onboardingActive });
          if (pendingRoomInvite) instance.setPendingRoomInvite(pendingRoomInvite);
          homeScreen = instance;
        }
        return homeScreen;
      })
      .catch((err) => {
        homeScreenPromise = null;
        throw err;
      });
    return homeScreenPromise;
  };

  const ensureClassSelect = (): Promise<ClassSelectUI> => {
    if (classSelect) return Promise.resolve(classSelect);
    classSelectPromise ??= import("./ui/ClassSelect")
      .then(({ ClassSelectUI }) => {
        if (!classSelect) {
          const instance = new ClassSelectUI(game);
          if (pendingRoomInvite) instance.setPendingRoomInvite(pendingRoomInvite);
          if (classSelectOnboardingDeps) instance.setOnboardingDeps(classSelectOnboardingDeps);
          classSelect = instance;
        }
        return classSelect;
      })
      .catch((err) => {
        classSelectPromise = null;
        throw err;
      });
    return classSelectPromise;
  };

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
      } else if (game.activeModal === "hero_profile") {
        heroProfileModal?.refreshIfChanged();
      }
    },
    onToast: (msg, tone) => hud?.toast(msg, tone),
    onModalChange: async (modal: ModalId, payload?: unknown) => {
      const requestId = ++modalRequestId;
      itemTooltip?.hide();
      homeScreen?.hide();
      loginScreen?.hide();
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
      heroProfileModal?.hide();
      pauseModal.classList.add("hidden");

      const hideHud = modal === "home" || modal === "class_select" || modal === "cutscene";
      hud?.setVisible(game.running && !hideHud);
      mobileTouch?.update();

      try {
        if (modal === "home") {
          if (onboardingActive && loginScreen) {
            void loginScreen.show();
          } else {
            const hs = await ensureHomeScreen();
            if (requestId !== modalRequestId) return;
            hs.show();
          }
        } else if (modal === "class_select") {
          const cs = await ensureClassSelect();
          if (requestId !== modalRequestId) return;
          const switching = Boolean((payload as { switching?: boolean } | undefined)?.switching);
          const modeOverride = (payload as { mode?: ClassSelectMode } | undefined)?.mode;
          cs.show(switching, switching ? "switchClass" : (modeOverride ?? activeCreateMode));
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
        } else if (modal === "hero_profile") {
          const { HeroProfileModalUI } = await import("./ui/HeroProfileModal");
          if (requestId !== modalRequestId) return;
          heroProfileModal ??= new HeroProfileModalUI(game, {
            onOpenRename: () => openCharacterRenameModal(),
            isGuestAccount: () =>
              onboardingActive
                ? (sessionStore?.getSession()?.kind ?? "guest") === "guest"
                : game.saveSys.isGuestMode,
          });
          heroProfileModal.show(
            payload as import("./ui/HeroProfileModal").HeroProfileShowPayload | undefined
          );
        } else if (modal === "pause") {
          pauseModal.classList.remove("hidden");
          syncPauseOnboardingBtns();
        }
      } catch (error) {
        if (requestId === modalRequestId) {
          console.error(`Failed to load the ${modal} screen`, error);
          handleAsyncModalLoadFailure(modal, error, {
            setModal: (nextModal, nextPayload) => game.setModal(nextModal, nextPayload),
            toast: (msg, tone) => hud?.toast(msg, tone),
          });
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
      if (game.activeModal === "hero_profile") {
        void heroProfileModal?.syncGuildMembership();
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
      if (game.activeModal === "hero_profile") {
        void heroProfileModal?.syncGuildMembership();
      }
    },
    onRequestRename: () => {
      if (game.activeModal && game.activeModal !== "hero_profile") {
        game.setModal(null);
      }
      openCharacterRenameModal();
    },
  });

  chatPanel = new ChatPanelUI(game);
  chatPanel.refreshConnection();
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

  // URL Invite Link (?room=CODE & optional ?ws=wss://...)
  const wsParam = validateWsOverrideUrl(params.get("ws"));
  if (wsParam) {
    game.coop.mode = "ws";
    game.coop.wsServerUrl = wsParam;
  }
  const roomParam = params.get("room");
  if (roomParam) {
    const cleanCode = normalizeRoomCode(roomParam);
    if (cleanCode) {
      pendingRoomInvite = cleanCode;
    }
  }

  game.saveSys.onStorageWarning((msg) => {
    hud.toast(msg, "warn");
  });

  if (onboardingActive) {
    const store = new SessionStore();
    const flowCtrl = new FlowController("boot");
    sessionStore = store;
    flow = flowCtrl;

    if (pendingRoomInvite) {
      store.setPendingRoomInvite(pendingRoomInvite);
    }

    const SAVE_SYNC_LABELS = {
      idle: ["◇", "Chỉ lưu trong phiên"],
      pending: ["◌", "Đang chờ đồng bộ save"],
      syncing: ["◌", "Đang đồng bộ save"],
      saved: ["✓", "Save đã đồng bộ"],
      offline: ["◌", "Đang đánh thức máy chủ / chờ mạng"],
      conflict: ["!", "Có xung đột save — cần chọn nhập local"],
      session_expired: ["!", "Phiên đăng nhập hết hạn — hãy đăng nhập lại"],
      error: ["!", "Lỗi đồng bộ save"],
    } as const;
    game.saveSys.onCloudStatusChange((status) => {
      const state = document.getElementById("hud-save-sync-state");
      if (state) {
        const [icon, label] = SAVE_SYNC_LABELS[status];
        state.textContent = icon;
        state.title = label;
        state.setAttribute("aria-label", label);
        state.dataset.state = status;
      }
      if (status === "session_expired" && game.running) {
        game.uiToast("⚠ Phiên đăng nhập hết hạn — hãy đăng nhập lại để lưu cloud.", "warn");
      }
    });
    const saveAndFlush = () => {
      if (game.running) game.saveGame(false);
      void game.saveSys.flushCloudSave().catch((error: unknown) => {
        console.warn("Could not flush cloud save before leaving the page.", error);
      });
    };
    window.setInterval(() => {
      if (game.running) {
        game.saveGame(false);
        void game.saveSys.flushCloudSave().catch((error: unknown) => {
          console.warn("Periodic cloud save failed.", error);
        });
      }
    }, 45_000);
    window.addEventListener("pagehide", saveAndFlush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveAndFlush();
    });

    const onboardingAccountClient = new AccountClient({
      onSessionSuperseded: (msg) => hud.toast(msg, "warn"),
      onPasswordRecovery: () => {
        if (flowCtrl.canTransition("OPEN_AUTH")) {
          flowCtrl.transition("OPEN_AUTH");
        }
        void openAuthModal?.({ mode: "recovery" });
      },
      onSessionChange: (account) => {
        if (!account) {
          game.gateway.disconnect();
          return;
        }
        void onboardingAccountClient
          .accessToken()
          .then((tok) => {
            if (tok) {
              game.gateway.updateAccessToken(tok, onboardingAccountClient.sessionLeaseId);
            }
          })
          .catch(() => {});
      },
    });

    const currentServer = (): ServerInfo =>
      loginScreen?.getSelectedServer() ?? availableServersCache[0] ?? getDefaultServers()[0];

    const computeSaveScope = (session: AuthSession, server: ServerInfo): string => {
      const serverPrefix =
        server.id && server.id !== LOCAL_OFFLINE_SERVER_ID ? `${server.id}_` : "";
      if (session.kind === "guest") {
        return `guest_${serverPrefix}${store.getDeviceId()}`;
      }
      return `${serverPrefix}${session.accountId}`;
    };

    const getAuthApiForServer = (server: ServerInfo): AuthApi => {
      const cacheKey = `${server.kind}:${server.authMode ?? "default"}:${server.id}:${server.url ?? ""}`;
      const existing = authApiCache.get(cacheKey);
      if (existing) return existing;
      const ticketHandlers = {
        consumeTicket: (itemId: string) => {
          const ok = game.inv.consumeItem(itemId, 1);
          if (ok && game.running) game.saveGame(false);
          syncPauseOnboardingBtns();
          return ok;
        },
        refundTicket: (itemId: string) => {
          game.inv.addItem(itemId, 1, 0);
          if (game.running) game.saveGame(false);
          syncPauseOnboardingBtns();
        },
      };
      const created: AuthApi =
        server.kind === "online" && server.authMode === "supabase"
          ? new SupabaseCloudAuthApi({
              serverId: server.id,
              serverUrl: server.url ?? "",
              accountClient: onboardingAccountClient,
              sessionStore: store,
              localFallback: new LocalAuthApi({
                sessionStore: store,
                serverId: server.id,
                serversProvider: async () => availableServersCache,
                ...ticketHandlers,
              }),
              ...ticketHandlers,
            })
          : server.kind === "online" && server.url
            ? new RemoteAuthApi({
                baseUrl: server.url,
                serverId: server.id,
                sessionStore: store,
                onTicketConsumed: (itemId) => {
                  game.inv.consumeItem(itemId, 1);
                  if (game.running) game.saveGame(false);
                  syncPauseOnboardingBtns();
                },
              })
            : new LocalAuthApi({
                sessionStore: store,
                serverId: server.id,
                serversProvider: async () => availableServersCache,
                ...ticketHandlers,
              });
      authApiCache.set(cacheKey, created);
      return created;
    };

    let remoteRefreshInFlight: Promise<string | null> | null = null;
    const remoteTokenProvider: AccessTokenProvider = {
      accessToken: async () => {
        const cur = store.getSession();
        if (!cur || cur.kind !== "user" || !cur.token || cur.token.startsWith("loc_")) {
          return null;
        }
        if (cur.expiresAt - Date.now() <= 60_000 && cur.refreshToken) {
          if (!remoteRefreshInFlight) {
            remoteRefreshInFlight = getAuthApiForServer(currentServer())
              .refresh()
              .then((next) => {
                if (next?.kind === "user" && next.token) {
                  game.gateway.updateAccessToken(next.token, null);
                  return next.token;
                }
                return null;
              })
              .catch(() => cur.token)
              .finally(() => {
                remoteRefreshInFlight = null;
              });
          }
          return remoteRefreshInFlight;
        }
        return cur.token;
      },
    };

    const syncCloudSubsystemsForSession = (session: AuthSession | null, server: ServerInfo) => {
      const supabaseActive =
        Boolean(session) &&
        session?.kind === "user" &&
        server.kind === "online" &&
        server.authMode === "supabase" &&
        onboardingAccountClient.isConfigured;
      const remoteActive =
        Boolean(session) &&
        session?.kind === "user" &&
        server.kind === "online" &&
        server.authMode !== "supabase" &&
        Boolean(server.url) &&
        Boolean(session?.token) &&
        !session!.token.startsWith("loc_");

      if ((supabaseActive || remoteActive) && session) {
        const provider: AccessTokenProvider = supabaseActive ? onboardingAccountClient : remoteTokenProvider;
        const leaseId = supabaseActive ? onboardingAccountClient.sessionLeaseId : null;
        const staffRole = supabaseActive ? (onboardingAccountClient.account?.role ?? "player") : "player";
        game.saveSys.setCloudProvider(new HttpCloudSaveProvider(provider));
        game.configureSocialAccount(provider, session.accountId);
        game.setMailboxClient(new MailboxClient(provider), staffRole);
        void game.syncServerLootState().catch(() => {});

        const gatewayServerId =
          server.id && server.id !== LOCAL_OFFLINE_SERVER_ID && server.id !== ONLINE_SERVER_ID
            ? server.id
            : availableServersCache.find(
                (s) => s.kind === "online" && s.id !== ONLINE_SERVER_ID
              )?.id ?? GameGatewayClient.getLastServerId();

        const hasExplicitDedicatedGateway =
          remoteActive ||
          Boolean(
            getRuntimeApiOverride() ||
              EXPLICIT_WS_BASE ||
              (EXPLICIT_API_BASE &&
                EXPLICIT_API_BASE !== SUPABASE_FUNCTIONS_API_BASE &&
                (!isHttpsPublicPage() || !isLoopbackEndpointUrl(EXPLICIT_API_BASE)))
          );
        if (game.gateway.isActiveFor(gatewayServerId)) {
          void provider
            .accessToken()
            .then((tok) => {
              if (tok) {
                game.gateway.updateAccessToken(tok, leaseId);
              }
              game.gateway.selectMap(game.currentMapId);
            })
            .catch(() => {});
        } else {
          void provider
            .accessToken()
            .then((tok) => {
              if (tok) {
                return game.gateway.connect(
                  gatewayServerId,
                  game.currentMapId,
                  tok,
                  leaseId,
                  { preferCloud: !hasExplicitDedicatedGateway }
                );
              }
            })
            .catch(() => {});
        }
      } else {
        game.saveSys.setCloudProvider(null);
        game.configureSocialAccount(null, null);
        game.setMailboxClient(null, "player");
        game.gateway.disconnect();
      }
    };

    const LEGACY_UNSCOPED_CLAIMED_KEY = "pixtel_legacy_save_claimed_v3";

    const syncScopeForSession = (session: AuthSession | null, server: ServerInfo) => {
      if (!session) {
        game.activeAccountId = null;
        game.activeAccountLabel = null;
        game.saveSys.setAccountScope(null);
        syncCloudSubsystemsForSession(null, server);
        return;
      }
      const scope = computeSaveScope(session, server);
      game.activeAccountId = session.accountId;
      game.activeAccountLabel = session.kind === "user" ? session.username : null;
      game.saveSys.setAccountScope(scope);
      syncCloudSubsystemsForSession(session, server);
      if (server.id === LOCAL_OFFLINE_SERVER_ID && !game.saveSys.hasSave()) {
        if (session.kind === "user" && session.username) {
          game.saveSys.migrateAccountScopeData(session.username.toLowerCase(), scope, session.accountId);
        }
        if (!game.saveSys.hasSave()) {
          let claimed = false;
          try {
            claimed = localStorage.getItem(LEGACY_UNSCOPED_CLAIMED_KEY) === "1";
          } catch {
            claimed = false;
          }
          if (!claimed && game.saveSys.migrateLegacyUnscopedSaveToActiveScope()) {
            try {
              localStorage.setItem(LEGACY_UNSCOPED_CLAIMED_KEY, "1");
            } catch {
              // Ignore storage quota errors
            }
          }
        }
      }
    };

    const joinPendingRoomIfAny = async () => {
      const code = store.consumePendingRoomInvite() ?? pendingRoomInvite;
      pendingRoomInvite = null;
      if (!code) return;
      try {
        await game.joinCoopSession(code);
        hud.toast(`Đã tự động vào tổ đội Co-op [${code}]!`, "good");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Mã phòng sai hoặc phòng đã đầy.";
        game.setModal("coop", { code });
        hud.toast(`Không thể vào phòng [${code}]: ${msg}`, "warn");
      }
    };

    const enterGameWithProfile = async (
      profile: CharacterProfile,
      opts: { enableGuide: boolean; playIntro: boolean }
    ) => {
      const server = currentServer();
      const sess = store.getSession();
      syncScopeForSession(sess, server);

      game.pendingPlayerName = profile.name;
      game.pendingGender = profile.appearance.gender;
      game.coop.playerName = profile.name;
      game.characterMeta = {
        name: profile.name,
        nameLocked: true,
        nameChangeCount: profile.nameChangeCount,
        classId: profile.classId,
        appearance: { ...profile.appearance },
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      };

      let hasLocalSave = Boolean(game.saveSys.load());
      if (!hasLocalSave && sess?.kind === "user" && server.kind === "online") {
        await game.saveSys.restoreCloudSave().catch(() => "empty" as const);
        hasLocalSave = Boolean(game.saveSys.load());
      }
      if (hasLocalSave && game.loadSavedGame()) {
        if (game.player.name !== profile.name) {
          game.applyCharacterRename(profile.name, profile);
        }
        game.player.gender = profile.appearance.gender;
        game.pendingGender = profile.appearance.gender;
        hud.update();
      } else {
        const hasPendingInvite = Boolean(store.peekPendingRoomInvite() || pendingRoomInvite);
        game.startNewGame(
          profile.classId,
          opts.enableGuide,
          profile.name,
          opts.playIntro && !hasPendingInvite,
          profile.appearance.gender,
          game.characterMeta,
          opts.enableGuide && !hasPendingInvite
        );
        if (sess?.kind === "user" && server.kind === "online") {
          game.saveGame(false);
        }
      }

      if (cinemaMode) {
        game.tutorialCompleted = true;
        game.tutorialActive = false;
        hud.update();
      }
      game.broadcastGatewayPresenceNow();
      await joinPendingRoomIfAny();
    };

    const resolveLocalLegacyFallbackProfile = async (
      server: ServerInfo,
      api: AuthApi,
      sess: AuthSession
    ): Promise<{ profile: CharacterProfile | null; needsOneTimeName: boolean }> => {
      if (server.kind !== "local" || !game.saveSys.hasSave()) {
        return { profile: null, needsOneTimeName: false };
      }
      if (game.saveSys.hasUnlockedLegacyName()) {
        return { profile: null, needsOneTimeName: true };
      }
      const loaded = game.saveSys.load();
      if (!loaded?.character?.nameLocked || !loaded.character.name) {
        return { profile: null, needsOneTimeName: false };
      }
      const backfilled = await api
        .createCharacter({
          classId: loaded.classId,
          gender: loaded.character.appearance.gender,
          name: loaded.character.name,
        })
        .catch(() => null);
      if (backfilled) {
        return { profile: backfilled, needsOneTimeName: false };
      }
      return {
        profile: {
          accountId: sess.accountId,
          serverId: server.id,
          name: loaded.character.name,
          nameUniqueKey: toCharacterNameUniqueKey(loaded.character.name),
          nameLocked: true,
          nameChangeCount: loaded.character.nameChangeCount,
          classId: loaded.classId,
          appearance: { ...loaded.character.appearance },
          createdAt: loaded.character.createdAt,
          updatedAt: loaded.character.updatedAt,
        },
        needsOneTimeName: false,
      };
    };

    const openCreateCharacterScreen = (forceMode?: ClassSelectMode) => {
      const isOneTime = forceMode === "oneTimeName" || game.saveSys.hasUnlockedLegacyName();
      if (isOneTime) {
        const loaded = game.saveSys.load();
        if (loaded) {
          game.pendingGender = loaded.player.gender ?? "male";
          if (game.player) {
            game.player.classId = loaded.classId;
            game.player.gender = game.pendingGender;
          }
        }
      }
      activeCreateMode = isOneTime ? "oneTimeName" : "create";
      game.setModal("class_select", { switching: false, mode: activeCreateMode });
    };

    const applyServerChange = (server: ServerInfo) => {
      const cur = store.getSession();
      if (cur) {
        const isLocalToken = cur.token.startsWith("loc_");
        if (server.kind === "online" && server.authMode === "supabase" && !isLocalToken) {
          if (cur.serverId !== server.id) {
            store.setSession({ ...cur, serverId: server.id });
          }
        } else {
          const mismatch =
            (server.kind === "local" && !isLocalToken) ||
            (server.kind === "online" && (isLocalToken || cur.serverId !== server.id));
          if (mismatch) {
            store.clearSession(false);
          }
        }
      }
      if (server.kind === "online" && server.authMode !== "supabase" && server.url && !wsParam) {
        const wsProto = server.url.startsWith("https://") ? "wss://" : "ws://";
        game.coop.wsServerUrl = `${wsProto}${server.url.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}/ws`;
      }
      syncScopeForSession(store.getSession(), server);
    };

    const login = new LoginScreenUI({
      sessionStore: store,
      getAuthApi: getAuthApiForServer,
      loadServers: async () => {
        availableServersCache = await fetchAvailableServers();
        return availableServersCache;
      },
      checkHasCharacterOnServer: async (server, api) => {
        const sess = store.getSession();
        if (!sess) return false;
        syncScopeForSession(sess, server);
        const charProfile = await api.getCharacter?.();
        if (charProfile) return true;
        return server.kind === "local" && game.saveSys.hasSave();
      },
      onOpenAuth: (opts) => {
        if (flowCtrl.canTransition("OPEN_AUTH")) {
          flowCtrl.transition("OPEN_AUTH");
        }
        void openAuthModal?.({
          mode: opts?.mode ?? "login",
          ...(opts?.prefillIdentifier ? { prefillIdentifier: opts.prefillIdentifier } : {}),
        });
      },
      onEnterCreateCharacter: () => {
        login.hide();
        if (flowCtrl.canTransition("PLAY_NEED_CHARACTER")) {
          flowCtrl.transition("PLAY_NEED_CHARACTER");
        }
        openCreateCharacterScreen();
      },
      onEnterGame: async () => {
        login.hide();
        const server = currentServer();
        const sess = store.getSession();
        syncScopeForSession(sess, server);
        const api = getAuthApiForServer(server);
        let profile = await api.getCharacter?.();
        if (!profile && sess) {
          const legacy = await resolveLocalLegacyFallbackProfile(server, api, sess);
          if (legacy.needsOneTimeName) {
            if (flowCtrl.canTransition("PLAY_NEED_CHARACTER")) {
              flowCtrl.transition("PLAY_NEED_CHARACTER");
            }
            openCreateCharacterScreen("oneTimeName");
            return;
          }
          profile = legacy.profile;
        }
        if (!profile) {
          if (flowCtrl.canTransition("PLAY_NEED_CHARACTER")) {
            flowCtrl.transition("PLAY_NEED_CHARACTER");
          }
          openCreateCharacterScreen();
          return;
        }
        if (flowCtrl.canTransition("PLAY_ENTER_GAME")) {
          flowCtrl.transition("PLAY_ENTER_GAME");
        }
        await enterGameWithProfile(profile, { enableGuide: false, playIntro: false });
      },
      onServerChanged: (server) => {
        applyServerChange(server);
      },
    });
    loginScreen = login;

    let authModalPromise: Promise<AuthModalUI> | null = null;
    const ensureAuthModal = (): Promise<AuthModalUI> => {
      if (authModal) return Promise.resolve(authModal);
      authModalPromise ??= import("./ui/AuthModal")
        .then(({ AuthModalUI }) => {
          if (!authModal) {
            authModal = new AuthModalUI({
              sessionStore: store,
              getAuthApi: () => getAuthApiForServer(currentServer()),
              getServerInfo: () => currentServer(),
              onSwitchToCloudServer: () => {
                const cloud =
                  availableServersCache.find((s) => s.kind === "online") ??
                  getDefaultServers().find((s) => s.kind === "online") ??
                  null;
                if (!cloud) return null;
                store.setSelectedServerId(cloud.id, { explicit: true });
                login.onExternalServerSwitch(cloud);
                applyServerChange(cloud);
                void login.refreshState();
                return cloud;
              },
              onAuthenticated: async (session, ctx) => {
                const server = currentServer();
                if (ctx.mode === "linkEmail") {
                  const serverPrefix =
                    server.id && server.id !== LOCAL_OFFLINE_SERVER_ID ? `${server.id}_` : "";
                  const prevScope =
                    pendingLinkPrevScope ||
                    game.saveSys.getAccountScope() ||
                    `guest_${serverPrefix}${store.getDeviceId()}`;
                  pendingLinkPrevScope = null;
                  const nextScope = computeSaveScope(session, server);
                  game.saveSys.migrateAccountScopeData(prevScope, nextScope, session.accountId);
                  game.activeAccountId = session.accountId;
                  game.activeAccountLabel = session.username;
                  syncCloudSubsystemsForSession(session, server);
                  if (game.running) game.saveGame(false);
                  syncPauseOnboardingBtns();
                  hud.update();
                  hud.toast("Liên kết Email thành công! Toàn bộ tiến trình được giữ nguyên.", "good");
                  return;
                }
                syncScopeForSession(session, server);
                const api = getAuthApiForServer(server);
                let profile = await api.getCharacter?.();
                if (!profile) {
                  const legacy = await resolveLocalLegacyFallbackProfile(server, api, session);
                  if (legacy.needsOneTimeName) {
                    login.hide();
                    if (flowCtrl.canTransition("AUTH_NEED_CHARACTER")) {
                      flowCtrl.transition("AUTH_NEED_CHARACTER");
                    }
                    openCreateCharacterScreen("oneTimeName");
                    return;
                  }
                  profile = legacy.profile;
                }
                if (profile) {
                  login.hide();
                  if (flowCtrl.canTransition("AUTH_ENTER_GAME")) {
                    flowCtrl.transition("AUTH_ENTER_GAME");
                  }
                  await enterGameWithProfile(profile, { enableGuide: false, playIntro: false });
                } else {
                  login.hide();
                  if (flowCtrl.canTransition("AUTH_NEED_CHARACTER")) {
                    flowCtrl.transition("AUTH_NEED_CHARACTER");
                  }
                  openCreateCharacterScreen();
                }
              },
              onCancel: () => {
                pendingLinkPrevScope = null;
                if (flowCtrl.state === "auth" && flowCtrl.canTransition("CLOSE_AUTH")) {
                  flowCtrl.transition("CLOSE_AUTH");
                }
              },
            });
          }
          return authModal;
        })
        .catch((err) => {
          authModalPromise = null;
          throw err;
        });
      return authModalPromise;
    };

    let authModalReqId = 0;
    openAuthModal = async (opts?: AuthModalOpenOptions) => {
      const reqId = ++authModalReqId;
      try {
        const modal = await ensureAuthModal();
        if (reqId !== authModalReqId) return;
        modal.open(opts);
      } catch (error) {
        console.error("Failed to load auth modal", error);
        hud?.toast("Không thể tải hộp thoại tài khoản. Vui lòng thử lại.", "warn");
      }
    };

    void onboardingAccountClient
      .restore()
      .then(async (restoredAccount) => {
        if (onboardingAccountClient.isPasswordRecoveryPending) {
          if (flowCtrl.canTransition("OPEN_AUTH")) {
            flowCtrl.transition("OPEN_AUTH");
          }
          await openAuthModal?.({ mode: "recovery" });
          return;
        }
        if (!restoredAccount) return;

        const existing = store.getSession();
        const existingValid = store.getSessionStatus() === "valid" && Boolean(existing);
        const restoredEmail = onboardingAccountClient.email ?? undefined;
        if (existingValid && existing) {
          if (!existing.email && restoredEmail && existing.accountId === restoredAccount.id) {
            store.setSession({ ...existing, email: restoredEmail });
            void login.refreshState();
          }
          return;
        }

        const server = currentServer();
        if (server.kind === "online" && server.authMode === "supabase") {
          const token = (await onboardingAccountClient.accessToken().catch(() => null)) ?? "sb_session";
          store.setSession({
            accountId: restoredAccount.id,
            username: restoredAccount.username,
            ...(restoredEmail ? { email: restoredEmail } : {}),
            token: token.startsWith("sbcloud_") ? token : `sbcloud_${token}`,
            refreshToken: "supabase_managed",
            expiresAt: Date.now() + 50 * 60_000,
            kind: "user",
            serverId: server.id,
          });
          void login.refreshState();
        }
      })
      .catch(() => null);
    activeGetAuthApi = () => getAuthApiForServer(currentServer());

    classSelectOnboardingDeps = {
      sessionStore: store,
      getAuthApi: () => getAuthApiForServer(currentServer()),
      onCharacterCreated: async (profile, { enableGuide }) => {
        classSelect?.hide();
        if (flowCtrl.canTransition("CHARACTER_CREATED")) {
          flowCtrl.transition("CHARACTER_CREATED");
        }
        await enterGameWithProfile(profile, { enableGuide, playIntro: true });
      },
      onOneTimeNameSaved: async (profile) => {
        classSelect?.hide();
        if (flowCtrl.canTransition("CHARACTER_CREATED")) {
          flowCtrl.transition("CHARACTER_CREATED");
        }
        await enterGameWithProfile(profile, { enableGuide: false, playIntro: false });
        hud.toast(`Đã lưu tên nhân vật ${profile.name}!`, "good");
      },
      onBackToLogin: () => {
        classSelect?.hide();
        if (flowCtrl.canTransition("RETURN_LOGIN")) {
          flowCtrl.transition("RETURN_LOGIN");
        }
        game.setModal("home");
      },
    };

    store.setRefreshHandler(async () => {
      try {
        const refreshed = await getAuthApiForServer(currentServer()).refresh();
        if (refreshed?.kind === "user" && refreshed.token && !refreshed.token.startsWith("loc_")) {
          game.gateway.updateAccessToken(refreshed.token, null);
        }
        return refreshed;
      } catch {
        return null;
      }
    });

    store.onExternalLogout(() => {
      if (game.running) {
        game.saveGame(false);
        game.running = false;
      }
      bgm.setTrack("login");
      authModalReqId += 1;
      renameModalReqId += 1;
      authModal?.close(false);
      renameModal?.close();
      classSelect?.hide();
      syncScopeForSession(null, currentServer());
      if (flowCtrl.canTransition("RETURN_LOGIN")) {
        flowCtrl.transition("RETURN_LOGIN");
      } else if (flowCtrl.canTransition("SESSION_EXPIRED")) {
        flowCtrl.transition("SESSION_EXPIRED");
      }
      game.setModal("home");
      hud.toast(VI.errors.SESSION_EXPIRED, "warn");
    });
  }

  window.visualViewport?.addEventListener("resize", () => {
    const active = document.activeElement;
    if (
      (active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement) &&
      active.closest(
        "#modal-auth, #screen-home, #screen-class-select, #modal-rename-char, #modal-coop, #modal-guild, #modal-trade"
      )
    ) {
      active.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });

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
  document.getElementById("btn-pause-save")!.addEventListener("click", () => {
    game.saveGame(true);
  });
  document.getElementById("btn-pause-link-email")?.addEventListener("click", () => {
    sfx.playUiClick();
    if (!onboardingActive || !openAuthModal) {
      hud.toast("Vui lòng bật chế độ Tài Khoản để liên kết Email bảo vệ tiến trình.", "info");
      return;
    }
    pendingLinkPrevScope = game.saveSys.getAccountScope();
    game.setModal(null);
    void openAuthModal({ mode: "linkEmail" });
  });
  document.getElementById("btn-pause-title")!.addEventListener("click", () => {
    sfx.playUiClick();
    game.saveGame(false);
    game.running = false;
    bgm.setTrack("login");
    if (onboardingActive && flow && flow.canTransition("RETURN_LOGIN")) {
      flow.transition("RETURN_LOGIN");
    }
    game.setModal("home");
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
  game.cinemaMode = cinemaMode;
  (window as unknown as { __pixtel?: PixTelOpenWorldGame }).__pixtel = game;
  if (cinemaMode) {
    game.tutorialCompleted = true;
    game.tutorialActive = false;
    const pixtelUi: Record<string, unknown> = {};
    Object.defineProperties(pixtelUi, {
      hud: { enumerable: true, get: () => hud },
      chatPanel: { enumerable: true, get: () => chatPanel },
      coopModal: { enumerable: true, get: () => coopModal ?? null },
      heroProfileModal: { enumerable: true, get: () => heroProfileModal ?? null },
      guildModal: { enumerable: true, get: () => guildController?.ui ?? null },
    });
    (window as unknown as { __pixtelUi?: Record<string, unknown> }).__pixtelUi = pixtelUi;

    void Promise.all([
      import("./ui/CoopModal").then(({ CoopModalUI }) => {
        coopModal ??= new CoopModalUI(game);
        if (pendingRoomInvite) coopModal.setDraftCode(pendingRoomInvite);
      }),
      import("./ui/HeroProfileModal").then(({ HeroProfileModalUI }) => {
        heroProfileModal ??= new HeroProfileModalUI(game, {
          onOpenRename: () => openCharacterRenameModal(),
          isGuestAccount: () =>
            onboardingActive
              ? (sessionStore?.getSession()?.kind ?? "guest") === "guest"
              : game.saveSys.isGuestMode,
        });
      }),
      import("./ui/tradeGuildController").then(({ GuildModalController }) => {
        guildController ??= new GuildModalController(game);
      }),
    ]).catch(() => {});
  }

  if (demoParam === "v31") {
    const openParam = params.get("open");
    const openModal: "inventory" | "forge" | null =
      openParam === "forge" ? "forge" : openParam === "none" ? null : "inventory";
    game.startV31DemoShowcase(openModal);
  } else if (onboardingActive && loginScreen && flow) {
    flow.transition("BOOT_READY");
    game.setModal("home");
  } else {
    // Legacy flow fallback (?onboarding=0 or VITE_ONBOARDING_ENABLED=false)
    game.setModal("home");
  }
  mobileTouch.update();
  game.startLoop();
}

window.addEventListener("DOMContentLoaded", bootstrap);
