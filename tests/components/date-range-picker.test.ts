import { describe, expect, it } from "vitest";
import { buildDateShortcuts, DEFAULT_ALL_FROM } from "@/components/patterns/date-range-picker";

describe("buildDateShortcuts", () => {
  it("返回统一的 9 项快捷选择，包含今年、去年和全部", () => {
    const items = buildDateShortcuts({ now: new Date(2026, 10, 29) });
    expect(items.map((item) => item.label)).toEqual([
      "今天",
      "昨天",
      "近 7 日",
      "近 30 日",
      "本月",
      "上月",
      "今年",
      "去年",
      "全部",
    ]);

    const byKey = Object.fromEntries(items.map((item) => [item.key, item.value]));
    expect(byKey.today).toEqual({ from: "2026-11-29", to: "2026-11-29" });
    expect(byKey.yesterday).toEqual({ from: "2026-11-28", to: "2026-11-28" });
    expect(byKey.last7).toEqual({ from: "2026-11-23", to: "2026-11-29" });
    expect(byKey.last30).toEqual({ from: "2026-10-31", to: "2026-11-29" });
    expect(byKey.thisMonth).toEqual({ from: "2026-11-01", to: "2026-11-29" });
    expect(byKey.lastMonth).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(byKey.thisYear).toEqual({ from: "2026-01-01", to: "2026-11-29" });
    expect(byKey.lastYear).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(byKey.all).toEqual({ from: DEFAULT_ALL_FROM, to: "2026-11-29" });
  });

  it("跨年 1 月 1 日正确计算昨天、上月与去年", () => {
    const items = buildDateShortcuts({ now: new Date(2026, 0, 1), allFrom: "2022-05-01" });
    const byKey = Object.fromEntries(items.map((item) => [item.key, item.value]));
    expect(byKey.yesterday).toEqual({ from: "2025-12-31", to: "2025-12-31" });
    expect(byKey.lastMonth).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(byKey.thisYear).toEqual({ from: "2026-01-01", to: "2026-01-01" });
    expect(byKey.lastYear).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(byKey.all).toEqual({ from: "2022-05-01", to: "2026-01-01" });
  });

  it("singleDay 模式仅保留今天与昨天，maxDate 正确截断结束日期", () => {
    const items = buildDateShortcuts({
      now: new Date(2026, 10, 29),
      singleDay: true,
      maxDate: "2026-11-28",
    });
    expect(items.map((item) => item.label)).toEqual(["今天", "昨天"]);
    expect(items[0]?.value).toEqual({ from: "2026-11-28", to: "2026-11-28" });
    expect(items[1]?.value).toEqual({ from: "2026-11-28", to: "2026-11-28" });
  });
});
