interface RateLimitEntry {
  timestamps: number[];
}

const globalRateStore = globalThis as unknown as {
  __cbCrmRateLimitStore?: Map<string, RateLimitEntry>;
  __cbCrmRateLimitLastPrune?: number;
};

const store =
  globalRateStore.__cbCrmRateLimitStore ??
  (globalRateStore.__cbCrmRateLimitStore = new Map<string, RateLimitEntry>());

const MAX_STORE_ENTRIES = 10_000;
const PRUNE_INTERVAL_MS = 60_000;

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneStore(now: number, maxWindowMs: number) {
  const lastPrune = globalRateStore.__cbCrmRateLimitLastPrune ?? 0;
  if (now - lastPrune < PRUNE_INTERVAL_MS && store.size < MAX_STORE_ENTRIES) {
    return;
  }
  globalRateStore.__cbCrmRateLimitLastPrune = now;
  const cutoff = now - maxWindowMs;
  for (const [key, entry] of store.entries()) {
    const kept = entry.timestamps.filter((t) => t > cutoff);
    if (kept.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = kept;
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneStore(now, Math.max(windowMs, 15 * 60_000));

  const cutoff = now - windowMs;
  const existing = store.get(key);
  const recent = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, { timestamps: recent });
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  store.set(key, { timestamps: recent });

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSeconds: 0,
  };
}
