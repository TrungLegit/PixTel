import { WORLD_COLS, WORLD_ROWS, TILE_SIZE, WAYPOINTS } from "../data/worldConfig";

export interface ActiveColorWave {
  wx: number;
  wy: number;
  r: number;
  maxR: number;
  speed: number;
}

/**
 * Tracks per-tile Color Restoration across the 160x160 seamless open world,
 * unlocked Chroma Waypoints, and animated expanding color-restoration waves.
 */
export class ColorRestorationSystem {
  readonly cols = WORLD_COLS;
  readonly rows = WORLD_ROWS;
  private readonly totalTiles = WORLD_COLS * WORLD_ROWS;
  readonly restoredGrid = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  readonly unlockedWaypoints = new Set<string>();
  readonly waves: ActiveColorWave[] = [];
  private readonly wavePrevR: number[] = [];
  private readonly wavePool: ActiveColorWave[] = [];
  restoredCount = 0;
  dirtyMapPixels = true;

  reset() {
    this.restoredGrid.fill(0);
    this.unlockedWaypoints.clear();
    for (let i = 0; i < this.waves.length; i++) {
      if (this.wavePool.length < 64) {
        this.wavePool.push(this.waves[i]!);
      }
    }
    this.waves.length = 0;
    this.wavePrevR.length = 0;
    this.restoredCount = 0;
    this.dirtyMapPixels = true;

    // Origin Town waypoint starts unlocked so the safe town glows with color!
    for (const wp of WAYPOINTS) {
      if (wp.initiallyUnlocked) {
        this.unlockedWaypoints.add(wp.id);
        this.revealInstant(wp.tx * TILE_SIZE + 8, wp.ty * TILE_SIZE + 8, wp.restoreRadiusTiles * TILE_SIZE);
      }
    }
  }

  loadUnlocked(ids: string[]) {
    this.reset();
    for (const id of ids) {
      const wp = WAYPOINTS.find((w) => w.id === id);
      if (wp && !this.unlockedWaypoints.has(wp.id)) {
        this.unlockedWaypoints.add(wp.id);
        this.revealInstant(wp.tx * TILE_SIZE + 8, wp.ty * TILE_SIZE + 8, wp.restoreRadiusTiles * TILE_SIZE);
      }
    }
  }

  isTileRestored(tx: number, ty: number): boolean {
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return false;
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return false;
    return this.restoredGrid[ty * this.cols + tx] === 1;
  }

  isWorldPosRestored(wx: number, wy: number): boolean {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return false;
    return this.isTileRestored(Math.floor(wx / TILE_SIZE), Math.floor(wy / TILE_SIZE));
  }

  triggerWave(wx: number, wy: number, maxRadiusPx: number, speedPxPerSec = 260) {
    if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(maxRadiusPx) || maxRadiusPx <= 0) {
      return;
    }
    const safeSpeed = Number.isFinite(speedPxPerSec) && speedPxPerSec > 0 ? speedPxPerSec : 260;
    const w = this.wavePool.pop();
    if (w) {
      w.wx = wx;
      w.wy = wy;
      w.r = 8;
      w.maxR = maxRadiusPx;
      w.speed = safeSpeed;
      this.waves.push(w);
    } else {
      this.waves.push({ wx, wy, r: 8, maxR: maxRadiusPx, speed: safeSpeed });
    }
    this.wavePrevR.push(0);
  }

  revealInstant(wx: number, wy: number, radiusPx: number): number {
    return this._revealRing(wx, wy, 0, radiusPx);
  }

  private _revealRing(wx: number, wy: number, prevRadiusPx: number, radiusPx: number): number {
    if (
      this.restoredCount >= this.totalTiles ||
      !Number.isFinite(wx) ||
      !Number.isFinite(wy) ||
      !Number.isFinite(radiusPx) ||
      radiusPx <= 0
    ) {
      return 0;
    }
    const safePrev = Number.isFinite(prevRadiusPx) && prevRadiusPx > 0 ? prevRadiusPx : 0;
    const ts = TILE_SIZE;
    const half = ts * 0.5;
    const cols = this.cols;
    const tx0 = Math.max(0, Math.floor((wx - radiusPx) / ts));
    const tx1 = Math.min(cols - 1, Math.floor((wx + radiusPx) / ts));
    const ty0 = Math.max(0, Math.floor((wy - radiusPx) / ts));
    const ty1 = Math.min(this.rows - 1, Math.floor((wy + radiusPx) / ts));
    const r2 = radiusPx * radiusPx;
    const safeInner = safePrev > 1.5 ? safePrev - 1.5 : 0;
    const safeInner2 = safeInner * safeInner;
    const grid = this.restoredGrid;
    let newly = 0;

    for (let ty = ty0; ty <= ty1; ty++) {
      const dy = ty * ts + half - wy;
      const dy2 = dy * dy;
      if (dy2 > r2) continue;
      const row = ty * cols;
      const outerDx = Math.sqrt(r2 - dy2);
      const rowTx0 = Math.max(tx0, Math.floor((wx - outerDx - half) / ts));
      const rowTx1 = Math.min(tx1, Math.ceil((wx + outerDx - half) / ts));

      if (safeInner2 > dy2) {
        const innerDx = Math.sqrt(safeInner2 - dy2);
        const leftEnd = Math.min(rowTx1, Math.ceil((wx - innerDx - half) / ts));
        const rightStart = Math.max(rowTx0, Math.floor((wx + innerDx - half) / ts));
        if (leftEnd >= rightStart) {
          for (let tx = rowTx0; tx <= rowTx1; tx++) {
            if (grid[row + tx]) continue;
            const dx = tx * ts + half - wx;
            if (dx * dx + dy2 <= r2) {
              grid[row + tx] = 1;
              this.restoredCount++;
              newly++;
            }
          }
        } else {
          for (let tx = rowTx0; tx <= leftEnd; tx++) {
            if (grid[row + tx]) continue;
            const dx = tx * ts + half - wx;
            if (dx * dx + dy2 <= r2) {
              grid[row + tx] = 1;
              this.restoredCount++;
              newly++;
            }
          }
          for (let tx = rightStart; tx <= rowTx1; tx++) {
            if (grid[row + tx]) continue;
            const dx = tx * ts + half - wx;
            if (dx * dx + dy2 <= r2) {
              grid[row + tx] = 1;
              this.restoredCount++;
              newly++;
            }
          }
        }
      } else {
        for (let tx = rowTx0; tx <= rowTx1; tx++) {
          if (grid[row + tx]) continue;
          const dx = tx * ts + half - wx;
          if (dx * dx + dy2 <= r2) {
            grid[row + tx] = 1;
            this.restoredCount++;
            newly++;
          }
        }
      }
    }
    if (newly > 0) this.dirtyMapPixels = true;
    return newly;
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]!;
      const prevR = this.wavePrevR[i] ?? 0;
      w.r += w.speed * dt;
      const targetR = w.r < w.maxR ? w.r : w.maxR;
      this._revealRing(w.wx, w.wy, prevR, targetR);
      this.wavePrevR[i] = targetR;
      if (w.r >= w.maxR) {
        const last = this.waves.length - 1;
        if (i !== last) {
          this.waves[i] = this.waves[last]!;
          this.wavePrevR[i] = this.wavePrevR[last]!;
        }
        this.waves.pop();
        this.wavePrevR.pop();
        if (this.wavePool.length < 64) {
          this.wavePool.push(w);
        }
      }
    }
  }

  getProgressPct(): number {
    return Math.min(100, Math.round((this.restoredCount / this.totalTiles) * 100));
  }
}
