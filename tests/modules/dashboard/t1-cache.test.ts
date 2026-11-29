import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearT1Cache,
  isHistoricalDateRange,
  scopeCacheKey,
  withT1Cache,
} from "@/modules/dashboard/t1-cache";

describe("dashboard T+1 server cache", () => {
  beforeEach(() => {
    clearT1Cache();
    vi.useRealTimers();
  });

  it("仅对历史日期区间启用缓存，当日或未来区间不缓存", () => {
    expect(isHistoricalDateRange("2026-11-28", "2026-11-29")).toBe(true);
    expect(isHistoricalDateRange("2026-11-29", "2026-11-29")).toBe(false);
    expect(isHistoricalDateRange("2026-11-30", "2026-11-29")).toBe(false);
  });

  it("按 DashboardScope 生成稳定且互不冲突的缓存键", () => {
    expect(scopeCacheKey({ kind: "all" })).toBe("all");
    expect(scopeCacheKey({ kind: "reject" })).toBe("reject");
    expect(scopeCacheKey({ kind: "broker_ids", ids: ["b9", "b2", "b5"] })).toBe(
      "broker_ids:b2,b5,b9",
    );
    expect(scopeCacheKey({ kind: "broker_ids", ids: ["b2", "b9"] })).not.toBe(
      scopeCacheKey({ kind: "broker_ids", ids: ["b2", "b5", "b9"] }),
    );
  });

  it("TTL 内命中缓存，bypass=true 强制穿透刷新，过期后重新查询", async () => {
    vi.useFakeTimers();
    const load = vi
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3);

    const first = await withT1Cache({ key: "k1", enabled: true, ttlMs: 1000, load });
    const cached = await withT1Cache({ key: "k1", enabled: true, ttlMs: 1000, load });
    expect(first).toBe(1);
    expect(cached).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);

    const bypassed = await withT1Cache({
      key: "k1",
      enabled: true,
      bypass: true,
      ttlMs: 1000,
      load,
    });
    expect(bypassed).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(1500);
    const afterExpiry = await withT1Cache({ key: "k1", enabled: true, ttlMs: 1000, load });
    expect(afterExpiry).toBe(3);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("enabled=false 时始终直查不读写缓存", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("a")
      .mockResolvedValueOnce("b");
    expect(await withT1Cache({ key: "live", enabled: false, load })).toBe("a");
    expect(await withT1Cache({ key: "live", enabled: false, load })).toBe("b");
    expect(load).toHaveBeenCalledTimes(2);
  });
});
