import type http from "node:http";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory fixed/sliding timestamp bucket rate limiter with bounded cardinality cleanup.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private lastPruneAt = 0;

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000
  ) {}

  consume(key: string, now = Date.now()): RateLimitResult {
    this.pruneIfNeeded(now);
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= this.maxAttempts) {
      const oldest = active[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1_000));
      this.hits.set(key, active);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    active.push(now);
    this.hits.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - active.length),
      retryAfterSeconds: 0,
    };
  }

  private pruneIfNeeded(now: number): void {
    if (now - this.lastPruneAt < this.windowMs && this.hits.size < this.maxKeys) return;
    this.lastPruneAt = now;
    const cutoff = now - this.windowMs;
    for (const [k, timestamps] of this.hits) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) this.hits.delete(k);
      else this.hits.set(k, active);
    }
  }
}

/**
 * Extracts normalized client IP for rate limiting, respecting `X-Forwarded-For` only when `trustProxy` is enabled.
 */
export function extractClientIp(req: http.IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers["x-forwarded-for"];
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0];
    if (first && first.trim()) return normalizeIp(first.trim());
  }
  return normalizeIp(req.socket.remoteAddress ?? "unknown");
}

function normalizeIp(ip: string): string {
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}
