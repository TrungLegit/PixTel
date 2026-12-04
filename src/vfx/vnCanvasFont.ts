import { FONTS, rasterText, textWidth } from "./pixelfx/core/font.js";

export type VnCanvasFontSize = "mini" | "big";

export interface VnTextStyle {
  font?: VnCanvasFontSize;
  color?: string;
  outline?: string | null;
  scale?: number;
  alpha?: number;
  align?: "left" | "center" | "right";
}

interface GlyphPixelCoords {
  width: number;
  count: number;
  coords: Int16Array; // interleaved [gx, gy, gx, gy, ...]
}

interface OffscreenStamp {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  padX: number;
  padY: number;
  textW: number;
}

export interface VnFontCacheStats {
  glyphCacheSize: number;
  stampCacheSize: number;
  glyphHits: number;
  stampHits: number;
  stampMisses: number;
  offscreenSupported: boolean;
}

const MAX_STAMP_CACHE = 160;

export const COMMON_VN_COMBAT_LABELS: readonly string[] = [
  "GỤC",
  "GỤC!",
  "CHÍ MẠNG!",
  "PHÁ GIÁP!",
  "SỐC NHIỆT!",
  "QUÁ TẢI!",
  "SIÊU DẪN!",
  "XÚC TÁC!",
  "BÙNG ĐỘC VIÊM!",
  "KHÚC XẠ CẦU VỒNG!",
  "CHROMA DODGE!",
  "GUARD BREAK!",
  "PARRY BREAK!",
  "SKILL BREAK!",
  "LEVEL UP!",
  "Ư Ơ Ễ Ặ",
];

function detectRealCanvasSupport(): boolean {
  try {
    return (
      typeof document !== "undefined" &&
      typeof HTMLCanvasElement !== "undefined" &&
      typeof document.createElement === "function"
    );
  } catch {
    return false;
  }
}

/**
 * 0-GC Vietnamese Pixel Canvas Font Renderer & Cache.
 * - Pre-packs glyph pixel coordinates into flat `Int16Array` buffers (0 allocations in render loop).
 * - Uses offscreen `<canvas>` stamps in browsers (`1 drawImage` per floating label).
 * - Falls back seamlessly to direct `fillRect` plotting on headless Node mock canvases.
 */
export class VnCanvasFontCache {
  private glyphCoords = new Map<string, GlyphPixelCoords>();
  private stamps = new Map<string, OffscreenStamp>();
  private stampOrder: string[] = [];
  private glyphHits = 0;
  private stampHits = 0;
  private stampMisses = 0;

  private readonly tmpCoords: number[] = [];

  measure(text: string, font: VnCanvasFontSize = "mini", scale = 1): { width: number; height: number } {
    const F = FONTS[font] ?? FONTS.mini;
    return {
      width: Math.round(textWidth(text, font) * scale),
      height: Math.round(F.h * scale),
    };
  }

  /** Gets or builds flat `Int16Array` pixel coordinates for a string (0-GC once cached). */
  getPixelCoords(text: string, font: VnCanvasFontSize = "mini"): GlyphPixelCoords {
    const key = `${font}\0${text}`;
    const cached = this.glyphCoords.get(key);
    if (cached) {
      this.glyphHits++;
      return cached;
    }

    this.tmpCoords.length = 0;
    rasterText(text, font, (gx: number, gy: number) => {
      this.tmpCoords.push(gx, gy);
    });

    const entry: GlyphPixelCoords = {
      width: textWidth(text, font),
      count: this.tmpCoords.length >> 1,
      coords: new Int16Array(this.tmpCoords),
    };
    this.glyphCoords.set(key, entry);
    return entry;
  }

  private _getOrBakeStamp(
    text: string,
    font: VnCanvasFontSize,
    color: string,
    outline: string | null
  ): OffscreenStamp | null {
    if (!detectRealCanvasSupport()) return null;

    const key = `${font}\0${color}\0${outline ?? ""}\0${text}`;
    const existing = this.stamps.get(key);
    if (existing) {
      this.stampHits++;
      return existing;
    }
    this.stampMisses++;

    const glyphData = this.getPixelCoords(text, font);
    const coords = glyphData.coords;
    const count = glyphData.count;
    let minX = 0;
    let maxX = Math.max(0, glyphData.width - 1);
    let minY = 0;
    let maxY = (FONTS[font]?.h ?? 5) - 1;

    for (let i = 0; i < count; i++) {
      const gx = coords[i * 2];
      const gy = coords[i * 2 + 1];
      if (gx < minX) minX = gx;
      if (gx > maxX) maxX = gx;
      if (gy < minY) minY = gy;
      if (gy > maxY) maxY = gy;
    }

    const padX = (outline ? 1 : 0) - minX;
    const padY = (outline ? 1 : 0) - minY;
    const w = Math.max(1, maxX - minX + 1 + (outline ? 2 : 0));
    const h = Math.max(1, maxY - minY + 1 + (outline ? 2 : 0));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const sctx = canvas.getContext("2d");
    if (!sctx) return null;
    sctx.imageSmoothingEnabled = false;

    if (outline) {
      sctx.fillStyle = outline;
      for (let i = 0; i < count; i++) {
        const px = coords[i * 2] + padX;
        const py = coords[i * 2 + 1] + padY;
        sctx.fillRect(px - 1, py, 3, 1);
        sctx.fillRect(px, py - 1, 1, 3);
      }
    }

    sctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const px = coords[i * 2] + padX;
      const py = coords[i * 2 + 1] + padY;
      sctx.fillRect(px, py, 1, 1);
    }

    if (this.stampOrder.length >= MAX_STAMP_CACHE) {
      const oldest = this.stampOrder.shift();
      if (oldest) this.stamps.delete(oldest);
    }
    this.stampOrder.push(key);

    const stamp: OffscreenStamp = {
      canvas,
      w,
      h,
      padX,
      padY,
      textW: glyphData.width,
    };
    this.stamps.set(key, stamp);
    return stamp;
  }

  /** Pre-warms glyph coordinate cache (and offscreen stamps in DOM) for common Vietnamese labels. */
  warmup(labels: readonly string[] = COMMON_VN_COMBAT_LABELS): void {
    for (const label of labels) {
      this.getPixelCoords(label, "mini");
      this.getPixelCoords(label, "big");
      if (detectRealCanvasSupport()) {
        this._getOrBakeStamp(label, "mini", "#ffffff", "#100c18");
        this._getOrBakeStamp(label, "big", "#ffe25a", "#100c18");
      }
    }
  }

  /**
   * Draws crisp Vietnamese pixel text onto `ctx` at `(x, y)` (0-GC on warm cache).
   * Supports `align` (`left` | `center` | `right`), integer `scale`, `alpha`, and 1px outline.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    style: VnTextStyle = {}
  ): void {
    if (!text) return;
    const font: VnCanvasFontSize = style.font ?? "mini";
    const color = style.color ?? "#ffffff";
    const outline = style.outline === undefined ? "#100c18" : style.outline;
    const scale = style.scale ?? 1;
    const alpha = style.alpha ?? 1;
    const align = style.align ?? "left";

    const glyphData = this.getPixelCoords(text, font);
    const scaledW = glyphData.width * scale;
    const ox = Math.round(
      align === "center" ? x - scaledW * 0.5 : align === "right" ? x - scaledW : x
    );
    const oy = Math.round(y);

    const stamp = this._getOrBakeStamp(text, font, color, outline);
    if (stamp) {
      const dx = ox - Math.round(stamp.padX * scale);
      const dy = oy - Math.round(stamp.padY * scale);
      const dw = Math.round(stamp.w * scale);
      const dh = Math.round(stamp.h * scale);
      const prevAlpha = ctx.globalAlpha;
      const prevSmooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      if (alpha < 1) ctx.globalAlpha = prevAlpha * alpha;
      ctx.drawImage(stamp.canvas, dx, dy, dw, dh);
      if (alpha < 1) ctx.globalAlpha = prevAlpha;
      ctx.imageSmoothingEnabled = prevSmooth;
      return;
    }

    // Headless Node / non-DOM mock canvas fast raster path (0-GC Int16Array scan)
    const coords = glyphData.coords;
    const count = glyphData.count;
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) ctx.globalAlpha = prevAlpha * alpha;

    if (outline) {
      ctx.fillStyle = outline;
      for (let i = 0; i < count; i++) {
        const px = ox + coords[i * 2] * scale;
        const py = oy + coords[i * 2 + 1] * scale;
        ctx.fillRect(px - scale, py, scale * 3, scale);
        ctx.fillRect(px, py - scale, scale, scale * 3);
      }
    }

    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const px = ox + coords[i * 2] * scale;
      const py = oy + coords[i * 2 + 1] * scale;
      ctx.fillRect(px, py, scale, scale);
    }

    if (alpha < 1) ctx.globalAlpha = prevAlpha;
  }

  clear(): void {
    this.glyphCoords.clear();
    this.stamps.clear();
    this.stampOrder.length = 0;
  }

  getStats(): VnFontCacheStats {
    return {
      glyphCacheSize: this.glyphCoords.size,
      stampCacheSize: this.stamps.size,
      glyphHits: this.glyphHits,
      stampHits: this.stampHits,
      stampMisses: this.stampMisses,
      offscreenSupported: detectRealCanvasSupport(),
    };
  }
}

export const vnCanvasFont = new VnCanvasFontCache();

export function drawVnText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style?: VnTextStyle
): void {
  vnCanvasFont.draw(ctx, text, x, y, style);
}

export function measureVnText(
  text: string,
  font: VnCanvasFontSize = "mini",
  scale = 1
): { width: number; height: number } {
  return vnCanvasFont.measure(text, font, scale);
}

export function warmupVnFont(labels?: readonly string[]): void {
  vnCanvasFont.warmup(labels);
}
