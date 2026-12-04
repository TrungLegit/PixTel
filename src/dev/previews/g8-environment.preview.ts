import type { DevPreviewPlugin, DevWorkbenchHost } from "../previewTypes";
import {
  AshMeadowEnvSlice,
  drawLegacyFillRectHazard,
  drawLegacyLoadingOverlay,
  type MeadowEnvOptions,
  type MeadowFrontierMode,
  type MeadowPlaqueBadgeKind,
} from "../../graphics/env/meadowEnvSlice";

interface G8PluginUiState {
  frontierMode: MeadowFrontierMode;
  windEnabled: boolean;
  weatherEnabled: boolean;
  hazardsEnabled: boolean;
  lightsEnabled: boolean;
  heroWalkEnabled: boolean;
  plaqueBadge: MeadowPlaqueBadgeKind;
  legacyCompare: boolean;
  frozenTransitionMs: number | null;
}

const uiState: G8PluginUiState = {
  frontierMode: "full",
  windEnabled: true,
  weatherEnabled: true,
  hazardsEnabled: true,
  lightsEnabled: true,
  heroWalkEnabled: true,
  plaqueBadge: "farm",
  legacyCompare: false,
  frozenTransitionMs: null,
};

let sharedSlice: AshMeadowEnvSlice | null = null;

function getSlice(): AshMeadowEnvSlice {
  if (!sharedSlice) {
    sharedSlice = new AshMeadowEnvSlice();
  }
  return sharedSlice;
}

const reusableOpts: MeadowEnvOptions = {
  restoredZone: true,
  qualityTier: "high",
  reducedMotion: false,
  reducedFlash: false,
  frontierMode: "full",
  windEnabled: true,
  weatherEnabled: true,
  hazardsEnabled: true,
  lightsEnabled: true,
  heroWalkEnabled: true,
  plaqueBadge: "farm",
  showGrid: false,
  showHitbox: false,
};

const reusableLegacyOpts: MeadowEnvOptions = { ...reusableOpts };

function syncEnvOptions(host: DevWorkbenchHost, legacy = false): MeadowEnvOptions {
  const out = legacy ? reusableLegacyOpts : reusableOpts;
  out.restoredZone = host.restoredZone;
  out.qualityTier = host.qualityTier;
  out.reducedMotion = host.reducedMotion;
  out.reducedFlash = host.reducedFlash;
  out.frontierMode = uiState.frontierMode;
  out.windEnabled = uiState.windEnabled;
  out.weatherEnabled = legacy ? false : uiState.weatherEnabled;
  out.hazardsEnabled = legacy ? false : uiState.hazardsEnabled;
  out.lightsEnabled = legacy ? false : uiState.lightsEnabled;
  out.heroWalkEnabled = uiState.heroWalkEnabled;
  out.plaqueBadge = uiState.plaqueBadge;
  out.showGrid = host.showGrid;
  out.showHitbox = host.showHitbox;
  return out;
}

export const plugin: DevPreviewPlugin = {
  id: "g8-environment",
  phase: "G8",
  title: "Ash Meadow Env",
  description:
    "Vertical Slice G8 Quần xã Ash Meadow: Dual-Grid Bleached ↔ Restored, nước 4f, bóng tường 4px, cây/bụi cỏ lay gió ±1px & lướt nhân vật, lightCanvas PA-A, Hazard 4f, hạt thời tiết theo QualityTier & chuyển cảnh 650ms / 200ms.",
  order: 40,

  mount(container: HTMLElement, host: DevWorkbenchHost) {
    let mounted = true;
    const slice = getSlice();

    container.innerHTML = `
      <div class="dvw-card">
        <div class="dvw-card-title">Quần Xã &amp; Khôi Phục Màu (Ash Meadow)</div>
        <div class="dvw-stat" id="g8p-status-line">Đang khởi tạo...</div>
        <div class="dvw-row">
          <button class="dvw-btn" id="g8p-tog-zone">🌓 Bleached ↔ Restored</button>
          <button class="dvw-btn" id="g8p-tog-frontier">🗺️ Biên Dual-Grid: Toàn Bộ</button>
          <button class="dvw-btn gold" id="g8p-wave">🌊 Sóng Khôi Phục (260 px/s)</button>
        </div>
      </div>

      <div class="dvw-card">
        <div class="dvw-card-title">Chuyển Cảnh 3 Pha (650 ms Wipe / 200 ms Crossfade)</div>
        <div class="dvw-stat" id="g8p-trans-line">Trạng thái: Sẵn sàng</div>
        <div class="dvw-row">
          <button class="dvw-btn active" id="g8p-play-trans">🌀 Chạy Chuyển Cảnh</button>
          <button class="dvw-btn" id="g8p-tog-badge">🏷️ Badge: BÃI FARM</button>
        </div>
        <div class="dvw-row">
          <button class="dvw-btn" data-freeze="live">▶ Live</button>
          <button class="dvw-btn" data-freeze="105">P1 Đóng (105ms)</button>
          <button class="dvw-btn" data-freeze="325">P2 Plaque (325ms)</button>
          <button class="dvw-btn" data-freeze="545">P3 Mở (545ms)</button>
        </div>
      </div>

      <div class="dvw-card">
        <div class="dvw-card-title">Lớp Hiệu Ứng, Gió, Thời Tiết &amp; Hazard 4f</div>
        <div class="dvw-row">
          <button class="dvw-btn active" id="g8p-tog-wind">🍃 Gió ±1px: BẬT</button>
          <button class="dvw-btn active" id="g8p-tog-weather">✨ Thời Tiết: BẬT</button>
          <button class="dvw-btn active" id="g8p-tog-hazard">☣️ Hazard 4f: BẬT</button>
        </div>
        <div class="dvw-row">
          <button class="dvw-btn active" id="g8p-tog-light">💡 LightCanvas PA-A: BẬT</button>
          <button class="dvw-btn active" id="g8p-tog-hero">🚶 Hero Lướt Cỏ: BẬT</button>
          <button class="dvw-btn warn" id="g8p-tog-legacy">🆚 Đối Chiếu Cũ (fillRect): TẮT</button>
        </div>
        <div class="dvw-drawer-desc">
          Mật độ hạt thời tiết tự động nhân theo QualityTier (<strong>Cao 100% / Vừa 50% / Thấp 20% / Tắt 0%</strong>), tự tắt khi <code>Bleached</code> hoặc <code>reducedMotion = true</code>.
        </div>
      </div>
    `;

    const statusEl = container.querySelector<HTMLElement>("#g8p-status-line")!;
    const transEl = container.querySelector<HTMLElement>("#g8p-trans-line")!;
    const btnZone = container.querySelector<HTMLButtonElement>("#g8p-tog-zone")!;
    const btnFrontier = container.querySelector<HTMLButtonElement>("#g8p-tog-frontier")!;
    const btnBadge = container.querySelector<HTMLButtonElement>("#g8p-tog-badge")!;
    const btnWind = container.querySelector<HTMLButtonElement>("#g8p-tog-wind")!;
    const btnWeather = container.querySelector<HTMLButtonElement>("#g8p-tog-weather")!;
    const btnHazard = container.querySelector<HTMLButtonElement>("#g8p-tog-hazard")!;
    const btnLight = container.querySelector<HTMLButtonElement>("#g8p-tog-light")!;
    const btnHero = container.querySelector<HTMLButtonElement>("#g8p-tog-hero")!;
    const btnLegacy = container.querySelector<HTMLButtonElement>("#g8p-tog-legacy")!;
    const freezeBtns = Array.from(container.querySelectorAll<HTMLButtonElement>("[data-freeze]"));

    const syncButtonsAndStats = () => {
      if (!mounted) return;
      const opts = syncEnvOptions(host);
      const m = slice.getMetrics(opts);
      const expectedMode =
        host.reducedMotion || host.qualityTier === "off" ? "Crossfade 200 ms" : "Iris Wipe 650 ms";

      statusEl.innerHTML =
        `Zone: <strong>${host.restoredZone ? "Restored" : "Bleached"}</strong> (${m.restoredTilePct}%) · ` +
        `Hạt: <strong>${m.activeWeatherParticles}/${m.maxWeatherParticles} (${m.weatherDensityPct}%)</strong> · ` +
        `Light: <strong>${m.lightsActive ? "PA-A BẬT" : "TẮT"}</strong>`;

      transEl.innerHTML =
        `Chế độ: <strong>${expectedMode}</strong> · ` +
        `Pha: <strong>${m.transitionActive ? `${m.transitionElapsedMs}/${m.transitionDurationMs}ms` : "Sẵn sàng"}</strong>`;

      btnZone.textContent = host.restoredZone ? "🌓 Đang Bật: Restored" : "🌓 Đang Bật: Bleached";
      btnZone.classList.toggle("good", host.restoredZone);

      btnFrontier.textContent =
        uiState.frontierMode === "split" ? "🗺️ Biên Dual-Grid: Chia Đôi" : "🗺️ Biên Dual-Grid: Toàn Bộ";
      btnFrontier.classList.toggle("active", uiState.frontierMode === "split");

      btnBadge.textContent =
        uiState.plaqueBadge === "danger" ? "🏷️ Badge: KHU NGUY HIỂM" : "🏷️ Badge: BÃI FARM";
      btnBadge.classList.toggle("warn", uiState.plaqueBadge === "danger");

      btnWind.textContent = `🍃 Gió ±1px: ${uiState.windEnabled ? "BẬT" : "TẮT"}`;
      btnWind.classList.toggle("active", uiState.windEnabled);

      btnWeather.textContent = `✨ Thời Tiết: ${uiState.weatherEnabled ? "BẬT" : "TẮT"}`;
      btnWeather.classList.toggle("active", uiState.weatherEnabled);

      btnHazard.textContent = `☣️ Hazard 4f: ${uiState.hazardsEnabled ? "BẬT" : "TẮT"}`;
      btnHazard.classList.toggle("active", uiState.hazardsEnabled);

      btnLight.textContent = `💡 LightCanvas PA-A: ${uiState.lightsEnabled ? "BẬT" : "TẮT"}`;
      btnLight.classList.toggle("active", uiState.lightsEnabled);

      btnHero.textContent = `🚶 Hero Lướt Cỏ: ${uiState.heroWalkEnabled ? "BẬT" : "TẮT"}`;
      btnHero.classList.toggle("active", uiState.heroWalkEnabled);

      btnLegacy.textContent = `🆚 Đối Chiếu Cũ (fillRect): ${uiState.legacyCompare ? "BẬT" : "TẮT"}`;
      btnLegacy.classList.toggle("active", uiState.legacyCompare);

      for (const b of freezeBtns) {
        const val = b.dataset.freeze;
        const active =
          (val === "live" && uiState.frozenTransitionMs === null) ||
          (val !== "live" && uiState.frozenTransitionMs === Number(val));
        b.classList.toggle("active", active);
      }
    };

    btnZone.addEventListener("click", () => {
      host.restoredZone = !host.restoredZone;
      host.requestRedraw?.();
      syncButtonsAndStats();
      host.setStatusNote?.(`G8 Ash Meadow: Chuyển vùng sang ${host.restoredZone ? "Restored" : "Bleached"}.`);
    });

    btnFrontier.addEventListener("click", () => {
      uiState.frontierMode = uiState.frontierMode === "full" ? "split" : "full";
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    container.querySelector("#g8p-wave")?.addEventListener("click", () => {
      host.restoredZone = true;
      uiState.frontierMode = "full";
      slice.triggerRestorationWave(240, 142);
      host.requestRedraw?.();
      syncButtonsAndStats();
      host.setStatusNote?.("G8 Ash Meadow: Bắn sóng khôi phục màu 260 px/s qua biên Dual-Grid.");
    });

    container.querySelector("#g8p-play-trans")?.addEventListener("click", () => {
      uiState.frozenTransitionMs = null;
      slice.triggerTransition({
        reducedMotion: host.reducedMotion,
        qualityTier: host.qualityTier,
        badge: uiState.plaqueBadge,
      });
      host.requestRedraw?.();
      syncButtonsAndStats();
      host.setStatusNote?.(
        host.reducedMotion || host.qualityTier === "off"
          ? "G8 Chuyển cảnh: Đang chạy Crossfade tĩnh 200 ms (ReducedMotion / VFX Off)."
          : "G8 Chuyển cảnh: Đang chạy Iris/Diamond Pixel Wipe 3 pha 650 ms."
      );
    });

    btnBadge.addEventListener("click", () => {
      uiState.plaqueBadge = uiState.plaqueBadge === "farm" ? "danger" : "farm";
      if (uiState.frozenTransitionMs !== null) {
        slice.setTransitionTimeMs(uiState.frozenTransitionMs, {
          reducedMotion: host.reducedMotion,
          qualityTier: host.qualityTier,
          badge: uiState.plaqueBadge,
        });
      }
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    for (const b of freezeBtns) {
      b.addEventListener("click", () => {
        const raw = b.dataset.freeze;
        if (raw === "live") {
          uiState.frozenTransitionMs = null;
          slice.setTransitionTimeMs(null, {
            reducedMotion: host.reducedMotion,
            qualityTier: host.qualityTier,
            badge: uiState.plaqueBadge,
          });
        } else {
          const ms = Number(raw);
          uiState.frozenTransitionMs = ms;
          slice.setTransitionTimeMs(ms, {
            reducedMotion: host.reducedMotion,
            qualityTier: host.qualityTier,
            badge: uiState.plaqueBadge,
          });
        }
        host.requestRedraw?.();
        syncButtonsAndStats();
      });
    }

    btnWind.addEventListener("click", () => {
      uiState.windEnabled = !uiState.windEnabled;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    btnWeather.addEventListener("click", () => {
      uiState.weatherEnabled = !uiState.weatherEnabled;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    btnHazard.addEventListener("click", () => {
      uiState.hazardsEnabled = !uiState.hazardsEnabled;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    btnLight.addEventListener("click", () => {
      uiState.lightsEnabled = !uiState.lightsEnabled;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    btnHero.addEventListener("click", () => {
      uiState.heroWalkEnabled = !uiState.heroWalkEnabled;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    btnLegacy.addEventListener("click", () => {
      uiState.legacyCompare = !uiState.legacyCompare;
      host.requestRedraw?.();
      syncButtonsAndStats();
    });

    syncButtonsAndStats();
    const timer = window.setInterval(syncButtonsAndStats, 250);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  },

  renderCanvas(
    ctx: CanvasRenderingContext2D,
    dt: number,
    elapsed: number,
    host: DevWorkbenchHost
  ) {
    const slice = getSlice();
    const opts = syncEnvOptions(host);

    if (uiState.frozenTransitionMs !== null) {
      slice.setTransitionTimeMs(uiState.frozenTransitionMs, {
        reducedMotion: host.reducedMotion,
        qualityTier: host.qualityTier,
        badge: uiState.plaqueBadge,
      });
      slice.update(0, opts);
    } else {
      slice.update(dt, opts);
    }

    if (uiState.legacyCompare) {
      slice.render(ctx, syncEnvOptions(host, true));
      drawLegacyFillRectHazard(ctx, "moss_pool", 116, 214, 24, elapsed, 101);
      drawLegacyFillRectHazard(ctx, "acid_pool", 214, 222, 24, elapsed, 102);
      drawLegacyFillRectHazard(ctx, "flame_trail", 364, 230, 24, elapsed, 103);
      drawLegacyFillRectHazard(ctx, "bleach_zone", 68, 162, 24, elapsed, 104);
      if (uiState.frozenTransitionMs !== null) {
        drawLegacyLoadingOverlay(ctx, "ĐỒNG CỎ XÁM");
      }
      return;
    }

    slice.render(ctx, opts);
  },
};

export default plugin;
