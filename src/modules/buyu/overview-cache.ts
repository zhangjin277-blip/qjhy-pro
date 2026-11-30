import "server-only";

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 60;

interface BuyuCacheEntry {
  payload: unknown;
  expiresAt: number;
}

const overviewCache = new Map<string, BuyuCacheEntry>();
const overviewCacheVersions = new Map<string, number>();
let nextCacheVersion = 0;

export function getBuyuOverviewCache(key: string): unknown | undefined {
  const entry = overviewCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    overviewCache.delete(key);
    return undefined;
  }
  return entry.payload;
}

export function beginBuyuOverviewCacheWrite(key: string): number {
  const version = ++nextCacheVersion;
  overviewCacheVersions.set(key, version);
  return version;
}

export function commitBuyuOverviewCacheWrite(key: string, version: number, payload: unknown): void {
  if (overviewCacheVersions.get(key) !== version) return;
  const now = Date.now();
  if (overviewCache.size >= CACHE_MAX_ENTRIES) {
    for (const [k, entry] of overviewCache) {
      if (entry.expiresAt <= now) overviewCache.delete(k);
    }
    if (overviewCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = overviewCache.keys().next().value;
      if (oldest !== undefined) overviewCache.delete(oldest);
    }
  }
  overviewCache.set(key, { payload, expiresAt: now + CACHE_TTL_MS });
}

export function finishBuyuOverviewCacheWrite(key: string, version: number): void {
  if (overviewCacheVersions.get(key) === version) {
    overviewCacheVersions.delete(key);
  }
}

export function clearBuyuOverviewCache(): void {
  overviewCache.clear();
  overviewCacheVersions.clear();
}
