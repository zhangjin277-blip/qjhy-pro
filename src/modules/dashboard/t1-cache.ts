import "server-only";
import { businessDate } from "@/lib/business-date";
import type { DashboardScope } from "./scope";

const DEFAULT_TTL_MS = 120_000;
const MAX_ENTRIES = 120;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

/**
 * 将 DashboardScope 序列化为确定性缓存键，确保不同经纪人权限范围之间严格隔离，
 * 绝不跨权限复用缓存数据。
 */
export function scopeCacheKey(scope: DashboardScope): string {
  if (scope.kind === "all") return "all";
  if (scope.kind === "reject") return "reject";
  const sortedIds = [...scope.ids].sort();
  return `broker_ids:${sortedIds.join(",")}`;
}

/** 仅对 T+1 历史区间启用短时缓存，当日实时数据始终直查数据库。 */
export function isHistoricalDateRange(dateTo: string, today = businessDate()): boolean {
  return dateTo < today;
}

export function clearT1Cache(): void {
  store.clear();
}

export async function withT1Cache<T>(options: {
  key: string;
  enabled: boolean;
  bypass?: boolean;
  ttlMs?: number;
  load: () => Promise<T>;
}): Promise<T> {
  const { key, enabled, bypass = false, ttlMs = DEFAULT_TTL_MS, load } = options;
  if (!enabled) {
    return load();
  }

  const now = Date.now();
  if (!bypass) {
    const existing = store.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }
  }

  const value = await load();
  if (store.size >= MAX_ENTRIES) {
    // 清理已过期条目；若仍满则淘汰最早写入的条目
    for (const [entryKey, entry] of store) {
      if (entry.expiresAt <= now) {
        store.delete(entryKey);
      }
    }
    if (store.size >= MAX_ENTRIES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) {
        store.delete(oldestKey);
      }
    }
  }

  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}
