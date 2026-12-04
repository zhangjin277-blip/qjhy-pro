import { describe, expect, it } from "vitest";

import {
  addDaysToDateString,
  computeGameAccountSla,
  computeReviewDueState,
  diffDays,
} from "@/modules/recruit-v2";

describe("recruit-v2 workflow helpers", () => {
  it("computes 7d and 14d review due dates accurately across month boundaries", () => {
    expect(addDaysToDateString("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDaysToDateString("2026-12-28", 14)).toBe("2027-01-11");
    expect(diffDays("2026-12-28", "2027-01-04")).toBe(7);
  });

  it("computes 24h game account SLA states (normal, warning, overdue, completed)", () => {
    const base = new Date("2026-12-01T10:00:00Z").getTime();
    const deadline = new Date(base + 24 * 3_600_000).toISOString();

    expect(computeGameAccountSla("not_requested", null, null, base).level).toBe("pending_request");

    const normal = computeGameAccountSla("requested", deadline, null, base + 10 * 3_600_000);
    expect(normal.level).toBe("normal");
    expect(normal.remainingHours).toBe(14);

    const warning = computeGameAccountSla("requested", deadline, null, base + 21 * 3_600_000);
    expect(warning.level).toBe("warning");
    expect(warning.remainingHours).toBe(3);

    const overdue = computeGameAccountSla("requested", deadline, null, base + 26 * 3_600_000);
    expect(overdue.level).toBe("overdue");
    expect(overdue.overdueHours).toBe(2);

    const issuedOnTime = computeGameAccountSla(
      "issued",
      deadline,
      new Date(base + 12 * 3_600_000).toISOString(),
      base + 30 * 3_600_000,
    );
    expect(issuedOnTime.level).toBe("completed");
    expect(issuedOnTime.overdueHours).toBe(0);

    const issuedLate = computeGameAccountSla(
      "issued",
      deadline,
      new Date(base + 27 * 3_600_000).toISOString(),
      base + 30 * 3_600_000,
    );
    expect(issuedLate.level).toBe("completed");
    expect(issuedLate.overdueHours).toBe(3);
  });

  it("computes 7d/14d review due states (upcoming, due_soon, overdue, completed)", () => {
    expect(computeReviewDueState(null, "pending", "7天", "2026-12-02").level).toBe("none");
    expect(computeReviewDueState("2026-12-05", "pending", "7天", "2026-12-02").level).toBe(
      "upcoming",
    );
    expect(computeReviewDueState("2026-12-03", "pending", "7天", "2026-12-02").level).toBe(
      "due_soon",
    );
    expect(computeReviewDueState("2026-12-02", "pending", "7天", "2026-12-02").level).toBe(
      "due_soon",
    );
    const overdue = computeReviewDueState("2026-11-30", "pending", "14天", "2026-12-02");
    expect(overdue.level).toBe("overdue");
    expect(overdue.label).toContain("逾期 2天");
    expect(computeReviewDueState("2026-11-30", "passed", "14天", "2026-12-02").level).toBe(
      "completed",
    );
  });
});
