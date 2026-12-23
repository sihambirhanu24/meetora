export interface RateLimitRule {
  limit: number;
  windowMs: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by (clientId, event).
 * Single-instance friendly for P0/P1; swap backing store to Redis if scaling
 * horizontally across multiple Render instances (Decision S4).
 */
export class WsRateLimiter {
  private buckets = new Map<string, number[]>();

  consume(key: string, rule: RateLimitRule, now = Date.now()): boolean {
    const cutoff = now - rule.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (timestamps.length >= rule.limit) {
      this.buckets.set(key, timestamps);
      return false;
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return true;
  }

  clearPrefix(prefix: string): void {
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) {
        this.buckets.delete(key);
      }
    }
  }

  get size(): number {
    return this.buckets.size;
  }
}
