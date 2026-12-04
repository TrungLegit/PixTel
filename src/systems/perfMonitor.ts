export interface PerfSnapshot {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  heapUsedMb: number | null;
  enemies: number;
  projectiles: number;
  vfxActive: number;
  sampleCount: number;
}

/**
 * Lightweight zero-allocation ring-buffer performance monitor tracking FPS,
 * frame-time percentiles (avg / p95 / max), JS heap memory, and runtime entity budgets.
 */
export class PerfMonitor {
  private readonly samples: Float64Array;
  private readonly sortedScratch: Float64Array;
  private cursor = 0;
  private filled = 0;

  constructor(private readonly windowSize = 120) {
    this.samples = new Float64Array(windowSize);
    this.sortedScratch = new Float64Array(windowSize);
  }

  recordFrameMs(frameMs: number) {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return;
    this.samples[this.cursor] = Math.min(250, frameMs);
    this.cursor = (this.cursor + 1) % this.windowSize;
    if (this.filled < this.windowSize) this.filled += 1;
  }

  getSnapshot(counts?: { enemies?: number; projectiles?: number; vfxActive?: number }): PerfSnapshot {
    const n = this.filled;
    if (n === 0) {
      return {
        fps: 0,
        avgFrameMs: 0,
        p95FrameMs: 0,
        maxFrameMs: 0,
        heapUsedMb: readHeapUsedMb(),
        enemies: counts?.enemies ?? 0,
        projectiles: counts?.projectiles ?? 0,
        vfxActive: counts?.vfxActive ?? 0,
        sampleCount: 0,
      };
    }
    let sum = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const v = this.samples[i];
      sum += v;
      if (v > max) max = v;
      this.sortedScratch[i] = v;
    }
    const view = this.sortedScratch.subarray(0, n);
    view.sort();
    const avg = sum / n;
    const p95 = view[Math.min(n - 1, Math.floor(n * 0.95))];
    return {
      fps: avg > 0 ? Math.round((1000 / avg) * 10) / 10 : 0,
      avgFrameMs: Math.round(avg * 100) / 100,
      p95FrameMs: Math.round(p95 * 100) / 100,
      maxFrameMs: Math.round(max * 100) / 100,
      heapUsedMb: readHeapUsedMb(),
      enemies: counts?.enemies ?? 0,
      projectiles: counts?.projectiles ?? 0,
      vfxActive: counts?.vfxActive ?? 0,
      sampleCount: n,
    };
  }
}

function readHeapUsedMb(): number | null {
  if (typeof performance !== "undefined") {
    const mem = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory;
    if (mem && typeof mem.usedJSHeapSize === "number") {
      return Math.round((mem.usedJSHeapSize / 1024 / 1024) * 10) / 10;
    }
  }
  return null;
}
