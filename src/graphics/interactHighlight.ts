import { PixelBuf, clamp, hexToU32, rgba } from "./pixelCraft";
import { clampFinite, createSafeCanvas } from "../vfx/graphicsSafety";

export type InteractFocusMode = "none" | "hover" | "active";

// Pre-baked RGBA shadow strings in 0.05 alpha increments to avoid per-call string allocations
const SHADOW_FILL_LUT: string[] = Array.from(
  { length: 21 },
  (_, i) => `rgba(8, 10, 20, ${(i * 0.05).toFixed(2)})`
);

function shadowFillForAlpha(alpha: number): string {
  const idx = Math.max(1, Math.min(20, Math.round(clampFinite(alpha, 0.05, 1, 0.35) * 20)));
  return SHADOW_FILL_LUT[idx]!;
}

/**
 * Draws a crisp 2-step pixel-art contact ellipse shadow directly beneath an entity's foot anchor `(sx, sy)`
 * using horizontal `fillRect` spans (zero `ctx.save/restore`, compatible with browser Canvas2D and headless mocks).
 */
export function drawGroundedShadow(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  ry = 2.5,
  alpha = 0.36
) {
  if (!ctx || !Number.isFinite(sx) || !Number.isFinite(sy) || !Number.isFinite(rx) || rx <= 0) {
    return;
  }
  const cx = Math.round(sx);
  const cy = Math.round(sy);
  const safeRy = clampFinite(ry, 1, 32, 2.5);
  const iry = Math.max(1, Math.round(safeRy));
  const safeAlpha = clampFinite(alpha, 0.05, 0.9, 0.36);
  const prevFill = ctx.fillStyle;

  // Step 1: Softer outer penumbra ellipse
  ctx.fillStyle = shadowFillForAlpha(safeAlpha * 0.58);
  const outerDenom = iry + 0.45;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / outerDenom;
    const span = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t))));
    ctx.fillRect(cx - span, cy + dy, span * 2, 1);
  }

  // Step 2: Darker grounded inner contact core
  const coreRx = rx * 0.68;
  const coreRy = Math.max(0, Math.round(iry * 0.6));
  if (coreRx >= 1.5) {
    ctx.fillStyle = shadowFillForAlpha(safeAlpha * 0.72);
    const coreDenom = coreRy + 0.55;
    for (let dy = -coreRy; dy <= coreRy; dy++) {
      const t = dy / coreDenom;
      const span = Math.max(1, Math.round(coreRx * Math.sqrt(Math.max(0, 1 - t * t))));
      ctx.fillRect(cx - span, cy + dy, span * 2, 1);
    }
  }

  ctx.fillStyle = prevFill;
}

/**
 * Draws crisp 4-corner pixel targeting brackets around an interactable entity when hovered or in [F] range.
 */
export function drawInteractFocusReticle(
  ctx: CanvasRenderingContext2D,
  sx: number,
  footY: number,
  halfW: number,
  height: number,
  accentHex: string,
  time: number,
  mode: Exclude<InteractFocusMode, "none">
) {
  if (!ctx || !Number.isFinite(sx) || !Number.isFinite(footY)) return;
  const safeTime = Number.isFinite(time) ? time : 0;
  const pulse = (Math.floor(safeTime * 6) & 1) === 0;
  const pad = mode === "active" && pulse ? 2 : 1;
  const x0 = Math.round(sx - halfW - pad);
  const x1 = Math.round(sx + halfW + pad);
  const y0 = Math.round(footY - height - pad);
  const y1 = Math.round(footY + 2 + pad);
  const arm = mode === "active" ? 4 : 3;

  const prevAlpha = ctx.globalAlpha;
  const prevFill = ctx.fillStyle;
  ctx.globalAlpha = mode === "active" ? 0.96 : 0.72;
  ctx.fillStyle = "#0b0914";
  // Dark corner backing for crisp contrast over bright terrain
  ctx.fillRect(x0 - 1, y0 - 1, arm + 2, 3);
  ctx.fillRect(x0 - 1, y0 - 1, 3, arm + 2);
  ctx.fillRect(x1 - arm - 1, y0 - 1, arm + 2, 3);
  ctx.fillRect(x1 - 1, y0 - 1, 3, arm + 2);
  ctx.fillRect(x0 - 1, y1 - 1, arm + 2, 3);
  ctx.fillRect(x0 - 1, y1 - arm - 1, 3, arm + 2);
  ctx.fillRect(x1 - arm - 1, y1 - 1, arm + 2, 3);
  ctx.fillRect(x1 - 1, y1 - arm - 1, 3, arm + 2);

  ctx.fillStyle = mode === "active" && pulse ? "#fff7b8" : accentHex;
  ctx.fillRect(x0, y0, arm, 1);
  ctx.fillRect(x0, y0, 1, arm);
  ctx.fillRect(x1 - arm + 1, y0, arm, 1);
  ctx.fillRect(x1, y0, 1, arm);
  ctx.fillRect(x0, y1, arm, 1);
  ctx.fillRect(x0, y1 - arm + 1, 1, arm);
  ctx.fillRect(x1 - arm + 1, y1, arm, 1);
  ctx.fillRect(x1, y1 - arm + 1, 1, arm);
  ctx.globalAlpha = prevAlpha;
  ctx.fillStyle = prevFill;
}

/**
 * Draws a sculpted faceted crystal/gem diamond directly inside a `PixelBuf` with top-left light facets,
 * alternating shadow planes, and an animated specular glint phase.
 */
export function drawFacetedGem(
  buf: PixelBuf,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ramp: Uint32Array,
  specCol = rgba(255, 255, 255, 255),
  phase = 0
) {
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(buf.h - 1, Math.ceil(cy + ry));
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(buf.w - 1, Math.ceil(cx + rx));
  const n = ramp.length;

  for (let y = y0; y <= y1; y++) {
    const ny = (y + 0.5 - cy) / Math.max(0.5, ry);
    const maxW = rx * Math.max(0, 1 - Math.abs(ny));
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (Math.abs(dx) > maxW) continue;
      const nx = dx / Math.max(0.5, maxW);
      const isLeft = nx < 0;
      const isUpper = ny < 0;
      let idx: number;
      if (Math.abs(nx) < 0.28 && Math.abs(ny) < 0.48) {
        idx = n - 1;
      } else if (isUpper && isLeft) {
        idx = Math.min(n - 1, Math.max(0, n - 2));
      } else if (isUpper || isLeft) {
        idx = Math.min(n - 1, Math.max(0, Math.floor((n - 1) * 0.6)));
      } else {
        idx = Math.max(0, Math.floor((n - 1) * 0.22));
      }
      buf.pset(x, y, ramp[clamp(idx, 0, n - 1)]);
    }
  }

  // Animated 4-phase specular sparkle along upper-left facet
  const glY = Math.round(cy - ry * 0.35 + ((phase % 4) - 1.5) * 0.6);
  const glX = Math.round(cx - rx * 0.28);
  buf.pset(glX, glY, specCol);
  if ((phase & 1) === 0) buf.pset(glX + 1, glY, specCol);
}

/**
 * Generates an offscreen 1px outer hover-rim canvas directly from a raw RGBA pixel buffer
 * without calling `getImageData` (100% deterministic in headless tests and mobile browsers).
 */
export function buildHoverRimCanvasFromPixels(
  srcPx: Uint32Array,
  w: number,
  h: number,
  rimHex = "#fff4a8"
): HTMLCanvasElement {
  const { canvas: c, ctx } = createSafeCanvas(w, h);
  if (!ctx) return c;
  const img = ctx.createImageData(w, h);
  const dst = new Uint32Array(img.data.buffer);
  const rimCol = hexToU32(rimHex, 235);
  const softRim = hexToU32(rimHex, 150);

  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && (srcPx[y * w + x] >>> 24) > 160;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid(x, y)) continue;
      const topOrLeft = solid(x + 1, y) || solid(x, y + 1);
      const botOrRight = solid(x - 1, y) || solid(x, y - 1);
      if (topOrLeft) dst[i] = rimCol;
      else if (botOrRight) dst[i] = softRim;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
