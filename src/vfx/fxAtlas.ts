import { createFrame, clearFrame, createFx } from "./pixelfx/core/index.js";
import {
  clampFinite,
  createSafeCanvas,
  detectInitialQualityTier,
  getQualityBudgets,
  releaseCanvas,
} from "./graphicsSafety";
import type { PixelfxModule } from "./pixelfxTypes";

export interface BakedAtlas {
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  fw: number;
  fh: number;
  cols: number;
  count: number;
  fps: number;
  duration: number;
  loop: boolean;
  pivotX: number;
  pivotY: number;
}

export interface BakeOptions {
  options?: Record<string, unknown>;
  fps?: number;
  maxDuration?: number | null;
  downscale?: number;
  layer?: "back" | "front" | null;
}

export interface FxAtlasCacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
  evictions: number;
}

/**
 * Bakes genuine pixelfx modules on-demand into tightly cropped two-buffer (color + additive light)
 * 2D sprite atlases for 60 FPS object-pooled open-world rendering, with bounded true-LRU VRAM eviction.
 */
export class FxAtlas {
  private cache = new Map<string, BakedAtlas>();
  private maxEntries: number;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(maxEntries?: number) {
    const defaultCap = getQualityBudgets(detectInitialQualityTier()).atlasCacheCap;
    this.maxEntries = Math.round(clampFinite(maxEntries ?? defaultCap, 8, 256, defaultCap));
  }

  get(key: string, mod: PixelfxModule, opts: BakeOptions = {}): BakedAtlas {
    const existing = this.cache.get(key);
    if (existing) {
      this.hits++;
      // Refresh true-LRU recency in Map insertion order
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }
    this.misses++;
    const atlas = this._bake(mod, opts);
    this._evictIfNeeded(this.maxEntries - 1);
    this.cache.set(key, atlas);
    return atlas;
  }

  setMaxCacheEntries(n: number): void {
    this.maxEntries = Math.round(clampFinite(n, 8, 256, this.maxEntries));
    this._evictIfNeeded(this.maxEntries);
  }

  getCacheStats(): FxAtlasCacheStats {
    return {
      size: this.cache.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }

  clear(): void {
    for (const atlas of this.cache.values()) {
      releaseCanvas(atlas.colorCanvas);
      releaseCanvas(atlas.lightCanvas);
    }
    this.cache.clear();
  }

  private _evictIfNeeded(targetSize: number): void {
    const limit = Math.max(0, targetSize);
    while (this.cache.size > limit) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) break;
      const evicted = this.cache.get(oldestKey);
      this.cache.delete(oldestKey);
      if (evicted) {
        releaseCanvas(evicted.colorCanvas);
        releaseCanvas(evicted.lightCanvas);
        this.evictions++;
      }
    }
  }

  private _bake(
    mod: PixelfxModule,
    { options = {}, fps = 18, maxDuration = null, downscale = 1, layer = null }: BakeOptions
  ): BakedAtlas {
    const meta = mod.meta ?? {};
    const [rawW0, rawH0] = meta.size ?? [128, 128];
    const rawW = Math.round(clampFinite(rawW0, 8, 1024, 128));
    const rawH = Math.round(clampFinite(rawH0, 8, 1024, 128));
    const [rawOX, rawOY] = meta.origin ?? [rawW >> 1, rawH >> 1];
    const safeFps = clampFinite(fps, 1, 60, 18);
    const safeDownscale = clampFinite(downscale, 0.1, 4, 1);
    const dur = maxDuration
      ? Math.min(clampFinite(meta.duration ?? 1, 0.05, 30, 1), clampFinite(maxDuration, 0.05, 30, 1))
      : clampFinite(meta.duration ?? 1, 0.05, 30, 1);
    const loop = !!meta.loop;
    const count = Math.max(2, Math.min(36, Math.round(dur * safeFps)));
    const dt = dur / count;

    const frame = createFrame(rawW, rawH, 0, 0);
    const inst = createFx(mod, { x: rawOX, y: rawOY, ...options });

    const snapshots: { color: Uint32Array; light: Uint32Array }[] = [];
    let minX = rawW, minY = rawH, maxX = -1, maxY = -1;

    for (let i = 0; i < count; i++) {
      if (i > 0) inst.update(dt);
      clearFrame(frame);
      inst.draw(frame, layer ?? undefined);

      const scanX0 = Math.max(0, Math.min(frame.cx0, frame.lx0));
      const scanY0 = Math.max(0, Math.min(frame.cy0, frame.ly0));
      const scanX1 = Math.min(rawW - 1, Math.max(frame.cx1, frame.lx1));
      const scanY1 = Math.min(rawH - 1, Math.max(frame.cy1, frame.ly1));

      const C = frame.color, L = frame.light;
      let hasPixels = false;
      if (scanX0 <= scanX1 && scanY0 <= scanY1) {
        for (let y = scanY0; y <= scanY1; y++) {
          const row = y * rawW;
          for (let x = scanX0; x <= scanX1; x++) {
            const idx = row + x;
            const ca = C[idx] >>> 24;
            const l = L[idx] & 0xffffff;
            const lMax = Math.max(l & 255, (l >>> 8) & 255, (l >>> 16) & 255);
            if (ca > 0 || lMax > 10) {
              hasPixels = true;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
      }
      if (!hasPixels && !loop && i > 2 && snapshots.length > 0) break;
      snapshots.push({ color: frame.color.slice(), light: frame.light.slice() });
    }

    if (maxX < minX || maxY < minY) {
      minX = 0; minY = 0; maxX = Math.min(15, rawW - 1); maxY = Math.min(15, rawH - 1);
    }

    minX = Math.max(0, minX - 1);
    minY = Math.max(0, minY - 1);
    maxX = Math.min(rawW - 1, maxX + 1);
    maxY = Math.min(rawH - 1, maxY + 1);

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const fw = Math.max(2, Math.round(cropW * safeDownscale));
    const fh = Math.max(2, Math.round(cropH * safeDownscale));
    const n = snapshots.length;
    const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n))));
    const rows = Math.ceil(n / cols);

    const colorRes = createSafeCanvas(cols * fw, rows * fh);
    const lightRes = createSafeCanvas(cols * fw, rows * fh);
    const colorCanvas = colorRes.canvas;
    const lightCanvas = lightRes.canvas;
    const cCtx = colorRes.ctx;
    const lCtx = lightRes.ctx;

    if (cCtx && lCtx) {
      const tmpCRes = createSafeCanvas(cropW, cropH);
      const tmpLRes = createSafeCanvas(cropW, cropH);
      try {
        const tmpCCtx = tmpCRes.ctx;
        const tmpLCtx = tmpLRes.ctx;
        if (tmpCCtx && tmpLCtx) {
          const cImg = tmpCCtx.createImageData(cropW, cropH);
          const cU32 = new Uint32Array(cImg.data.buffer);
          const lImg = tmpLCtx.createImageData(cropW, cropH);
          const lU32 = new Uint32Array(lImg.data.buffer);

          for (let i = 0; i < n; i++) {
            const snap = snapshots[i];
            for (let y = 0; y < cropH; y++) {
              const sRow = (minY + y) * rawW + minX;
              const dRow = y * cropW;
              for (let x = 0; x < cropW; x++) {
                cU32[dRow + x] = snap.color[sRow + x];
                const px = snap.light[sRow + x];
                const r = px & 255;
                const g = (px >>> 8) & 255;
                const b = (px >>> 16) & 255;
                const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
                if (a === 0) {
                  lU32[dRow + x] = 0;
                } else {
                  const inv = 255 / a;
                  lU32[dRow + x] =
                    ((a << 24) |
                      (Math.min(255, (b * inv + 0.5) | 0) << 16) |
                      (Math.min(255, (g * inv + 0.5) | 0) << 8) |
                      Math.min(255, (r * inv + 0.5) | 0)) >>>
                    0;
                }
              }
            }
            tmpCCtx.putImageData(cImg, 0, 0);
            tmpLCtx.putImageData(lImg, 0, 0);
            const gx = (i % cols) * fw;
            const gy = Math.floor(i / cols) * fh;
            cCtx.drawImage(tmpCRes.canvas, 0, 0, cropW, cropH, gx, gy, fw, fh);
            lCtx.drawImage(tmpLRes.canvas, 0, 0, cropW, cropH, gx, gy, fw, fh);
          }
        }
      } finally {
        // Always release temporary staging canvas VRAM immediately after baking
        releaseCanvas(tmpCRes.canvas);
        releaseCanvas(tmpLRes.canvas);
      }
    }

    return {
      colorCanvas,
      lightCanvas,
      fw,
      fh,
      cols,
      count: n,
      fps: safeFps,
      duration: n * dt,
      loop,
      pivotX: Math.round((rawOX - minX) * safeDownscale),
      pivotY: Math.round((rawOY - minY) * safeDownscale),
    };
  }
}
