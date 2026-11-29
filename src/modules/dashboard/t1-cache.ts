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
const keyVersions = new Map<string, number>();
let nextWriteVersion = 0;

/**
 * 将 DashboardScope 序列化为确定性缓存键，确保不同经纪人权限范围之间严格隔离，
 * 使用 JSON.stringify 避免 ID 中含逗号等分隔符导致键碰撞。
 */
export function scopeCacheKey(scope: DashboardScope): string {
  if (scope.kind === "all") return "all";
  if (scope.kind === "reject") return "reject";
  const sortedIds = [...scope.ids].sort();
  return `broker_ids:${JSON.stringify(sortedIds)}`;
}

/** 仅对 T+1 历史区间启用短时缓存，当日实时数据始终直查数据库。 */
export function isHistoricalDateRange(dateTo: string, today = businessDate()): boolean {
  return dateTo < today;
}

export function clearT1Cache(): void {
  store.clear();
  keyVersions.clear();
  nextWriteVersion = 0;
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

  const writeVersion = ++nextWriteVersion;
  keyVersions.set(key, writeVersion);
  const value = await load();

  // 若在本次查询期间已有更新的请求发起（例如手动刷新），跳过回写，防止旧结果覆盖新缓存。
  if (keyVersions.get(key) !== writeVersion) {
    return value;
  }

  const writeTime = Date.now();
  if (store.size >= MAX_ENTRIES) {
    // 清理已过期条目；若仍满则淘汰最早写入的条目
    for (const [entryKey, entry] of store) {
      if (entry.expiresAt <= writeTime) {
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

  store.set(key, { value, expiresAt: writeTime + ttlMs });
  return value;
}
