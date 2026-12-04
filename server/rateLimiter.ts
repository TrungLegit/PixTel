import type http from "node:http";
import { isIP } from "node:net";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxTrackedKeys = 10_000
  ) {}

  consume(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      if (this.buckets.size >= this.maxTrackedKeys) {
        this.prune(now);
        if (this.buckets.size >= this.maxTrackedKeys) {
          const oldestKey = this.buckets.keys().next().value;
          if (typeof oldestKey === "string") this.buckets.delete(oldestKey);
        }
      }
      bucket = { timestamps: [] };
      this.buckets.set(key, bucket);
    }

    while (bucket.timestamps.length > 0 && bucket.timestamps[0]! <= cutoff) {
      bucket.timestamps.shift();
    }

    if (bucket.timestamps.length >= this.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryMs = Math.max(1_000, oldest + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1_000),
      };
    }

    bucket.timestamps.push(now);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  private prune(now: number) {
    const cutoff = now - this.windowMs;
    for (const [key, bucket] of this.buckets) {
      while (bucket.timestamps.length > 0 && bucket.timestamps[0]! <= cutoff) {
        bucket.timestamps.shift();
      }
      if (bucket.timestamps.length === 0) {
        this.buckets.delete(key);
      }
    }
  }
}

function normalizeIp(raw: string | undefined): string {
  if (!raw) return "unknown";
  const trimmed = raw.trim();
  const stripped = trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
  return isIP(stripped) ? stripped : "unknown";
}

export function extractClientIp(req: http.IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers["x-forwarded-for"];
    const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (typeof first === "string" && first.trim()) {
      const leftmost = first.split(",")[0]?.trim();
      const parsed = normalizeIp(leftmost);
      if (parsed !== "unknown") return parsed;
    }
  }
  return normalizeIp(req.socket.remoteAddress);
}
