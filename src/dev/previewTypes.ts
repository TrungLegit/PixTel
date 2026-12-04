import type { VfxManager } from "../vfx/vfxManager";

export type QualityTier = "high" | "medium" | "low" | "off";
export type WorkbenchZoom = 1 | 2 | 4;
export type WorkbenchBackdrop = "dark" | "grid16" | "town_restored" | "ruins_bleached";
export type WorkbenchLayerView = "composite" | "back" | "front";

/** Real-time telemetry metrics exposed by the `/dev/vfx` workbench loop. */
export interface WorkbenchDrawStats {
  fps: number;
  meanMs: number;
  p95Ms: number;
  drawImageCalls: number;
  fillRectCalls: number;
  lighterCalls: number;
  activeLiveFx: number;
  activePooledFx: number;
  activeDots: number;
  activeTexts: number;
  activeTelegraphs: number;
  droppedByBudget: number;
  bakedTileSets?: number;
  totalTileSets?: number;
  offscreenCanvases?: number;
  offscreenMB?: number;
  vfxBakedAtlases?: number;
  lighterSkipped?: number;
  warmedMapsCount?: number;
}

/**
 * Shared toolbar state & runtime services passed to every built-in workbench tab
 * and auto-discovered `src/dev/previews/*.preview.ts` plugin.
 */
export interface DevWorkbenchHost {
  qualityTier: QualityTier;
  reducedMotion: boolean;
  screenShake: boolean;
  reducedFlash: boolean;
  restoredZone: boolean;
  zoom: WorkbenchZoom;
  paused: boolean;
  stepFrames: number;
  timeScale: number;
  vfx: VfxManager;
  readonly viewportWidth?: number;
  readonly viewportHeight?: number;
  readonly backdrop?: WorkbenchBackdrop;
  readonly layerView?: WorkbenchLayerView;
  readonly showGrid?: boolean;
  readonly showHitbox?: boolean;
  readonly telemetry?: Readonly<WorkbenchDrawStats>;
  requestRedraw?: () => void;
  setStatusNote?: (note: string) => void;
}

/**
 * Conflict-free extension contract for Wave 3 & Wave 4 preview tabs.
 * Drop a `src/dev/previews/gX-*.preview.ts` file exporting a `DevPreviewPlugin`
 * (default export or `export const plugin`) to register a tab automatically.
 */
export interface DevPreviewPlugin {
  id: string;
  phase: string;
  title: string;
  description: string;
  order?: number;
  mount?(container: HTMLElement, host: DevWorkbenchHost): void | (() => void);
  renderCanvas?(
    ctx: CanvasRenderingContext2D,
    dt: number,
    elapsed: number,
    host: DevWorkbenchHost
  ): void;
}

/** Supported module export shapes returned by `import.meta.glob('./previews/*.preview.ts', { eager: true })`. */
export interface DevPreviewModuleShape {
  default?: DevPreviewPlugin | readonly DevPreviewPlugin[];
  plugin?: DevPreviewPlugin;
  plugins?: readonly DevPreviewPlugin[];
}

function isPreviewPlugin(candidate: unknown): candidate is DevPreviewPlugin {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate as Partial<DevPreviewPlugin>;
  return (
    typeof obj.id === "string" &&
    obj.id.length > 0 &&
    typeof obj.phase === "string" &&
    typeof obj.title === "string" &&
    typeof obj.description === "string"
  );
}

/** Extracts, deduplicates, and deterministically orders plugins loaded via `import.meta.glob`. */
export function extractPreviewPlugins(
  modules: Record<string, DevPreviewModuleShape>
): DevPreviewPlugin[] {
  const seen = new Set<string>();
  const collected: DevPreviewPlugin[] = [];

  const pushIfValid = (item: unknown) => {
    if (!isPreviewPlugin(item) || seen.has(item.id)) return;
    seen.add(item.id);
    collected.push(item);
  };

  for (const path of Object.keys(modules).sort()) {
    const mod = modules[path];
    if (!mod) continue;
    if (Array.isArray(mod.default)) {
      for (const p of mod.default) pushIfValid(p);
    } else {
      pushIfValid(mod.default);
    }
    pushIfValid(mod.plugin);
    if (Array.isArray(mod.plugins)) {
      for (const p of mod.plugins) pushIfValid(p);
    }
  }

  return collected.sort((a, b) => {
    const orderDiff = (a.order ?? 100) - (b.order ?? 100);
    if (orderDiff !== 0) return orderDiff;
    const phaseDiff = a.phase.localeCompare(b.phase);
    if (phaseDiff !== 0) return phaseDiff;
    return a.title.localeCompare(b.title);
  });
}
