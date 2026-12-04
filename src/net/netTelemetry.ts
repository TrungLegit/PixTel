export interface TelemetrySnapshot {
  rttMs: number;
  jitterMs: number;
  txKBps: number;
  rxKBps: number;
  txPackets: number;
  rxPackets: number;
}

interface ByteSample {
  at: number;
  bytes: number;
}

/**
 * Lightweight rolling network telemetry tracker measuring RTT, jitter,
 * and 2-second windowed TX/RX throughput in KB/s.
 */
export class NetTelemetry {
  private rttSamples: number[] = [];
  private txSamples: ByteSample[] = [];
  private rxSamples: ByteSample[] = [];
  private totalTxPackets = 0;
  private totalRxPackets = 0;
  private readonly windowMs: number;

  constructor(windowMs = 2_000) {
    this.windowMs = windowMs;
  }

  recordTx(bytes: number, now = Date.now()): void {
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    this.txSamples.push({ at: now, bytes });
    this.totalTxPackets += 1;
    this.prune(now);
  }

  recordRx(bytes: number, now = Date.now()): void {
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    this.rxSamples.push({ at: now, bytes });
    this.totalRxPackets += 1;
    this.prune(now);
  }

  recordRtt(rttMs: number): void {
    if (!Number.isFinite(rttMs) || rttMs < 0 || rttMs > 60_000) return;
    this.rttSamples.push(Math.round(rttMs));
    if (this.rttSamples.length > 16) {
      this.rttSamples.splice(0, this.rttSamples.length - 16);
    }
  }

  snapshot(now = Date.now()): TelemetrySnapshot {
    this.prune(now);
    const rttMs = this.rttSamples.length
      ? Math.round(this.rttSamples.reduce((sum, v) => sum + v, 0) / this.rttSamples.length)
      : 0;
    let jitterMs = 0;
    if (this.rttSamples.length > 1) {
      let diffSum = 0;
      for (let i = 1; i < this.rttSamples.length; i++) {
        diffSum += Math.abs(this.rttSamples[i]! - this.rttSamples[i - 1]!);
      }
      jitterMs = Math.round(diffSum / (this.rttSamples.length - 1));
    }
    const windowSec = this.windowMs / 1_000;
    const txBytes = this.txSamples.reduce((sum, s) => sum + s.bytes, 0);
    const rxBytes = this.rxSamples.reduce((sum, s) => sum + s.bytes, 0);
    return {
      rttMs,
      jitterMs,
      txKBps: Math.round((txBytes / 1024 / windowSec) * 100) / 100,
      rxKBps: Math.round((rxBytes / 1024 / windowSec) * 100) / 100,
      txPackets: this.totalTxPackets,
      rxPackets: this.totalRxPackets,
    };
  }

  reset(): void {
    this.rttSamples = [];
    this.txSamples = [];
    this.rxSamples = [];
    this.totalTxPackets = 0;
    this.totalRxPackets = 0;
  }

  private prune(now: number): void {
    const cutoff = now - this.windowMs;
    while (this.txSamples.length > 0 && this.txSamples[0]!.at < cutoff) {
      this.txSamples.shift();
    }
    while (this.rxSamples.length > 0 && this.rxSamples[0]!.at < cutoff) {
      this.rxSamples.shift();
    }
  }
}
