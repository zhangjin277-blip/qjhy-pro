import { describe, it, expect } from "vitest";
import {
  mergePermissions,
  scopeAtLeast,
  MAX_SCOPE,
  isModuleVisible,
  resolveVisibleModulesFromRows,
} from "@/modules/permissions/resolve";
import type { Scope } from "@/modules/permissions";

describe("scopeAtLeast", () => {
  it("none < self < team < all", () => {
    expect(scopeAtLeast("all", "team")).toBe(true);
    expect(scopeAtLeast("team", "all")).toBe(false);
    expect(scopeAtLeast("self", "self")).toBe(true);
    expect(scopeAtLeast("none", "self")).toBe(false);
  });
});

describe("MAX_SCOPE", () => {
  it("returns the strongest scope", () => {
    const cases: [Scope, Scope, Scope][] = [
      ["none", "self", "self"],
      ["team", "self", "team"],
      ["all", "team", "all"],
      ["none", "none", "none"],
    ];
    for (const [a, b, want] of cases) {
      expect(MAX_SCOPE(a, b)).toBe(want);
    }
  });
});

describe("mergePermissions (通用默认 · 个人优先)", () => {
  const role = { scope: "self" as Scope, points: ["account_edit", "schedule_edit"] };

  it("only role default — no dept_leader, no override", () => {
    const p = mergePermissions(role, false, null);
    expect(p.scope).toBe("self");
    expect([...p.points].sort()).toEqual(["account_edit", "schedule_edit"]);
  });

  it("dept_leader=true upgrades scope to team (points unchanged)", () => {
    const p = mergePermissions(role, true, null);
    expect(p.scope).toBe("team");
    expect(p.points.has("account_edit")).toBe(true);
    expect(p.points.size).toBe(2);
  });

  it("dept_leader doesn't downgrade if role is already higher", () => {
    const p = mergePermissions({ scope: "all", points: [] }, true, null);
    expect(p.scope).toBe("all");
  });

  it("override.scope upgrades to higher", () => {
    const p = mergePermissions(role, false, { scope: "all" });
    expect(p.scope).toBe("all");
  });

  it("个人范围可以收窄岗位默认范围", () => {
    const p = mergePermissions({ scope: "team", points: [] }, false, { scope: "self" });
    expect(p.scope).toBe("self");
  });

  const scopes: Scope[] = ["none", "self", "team", "all"];
  it.each(
    scopes.flatMap((positionScope) =>
      scopes.flatMap((personalScope) =>
        [false, true].map((leader) => ({ positionScope, personalScope, leader })),
      ),
    ),
  )(
    "岗位 $positionScope，个人 $personalScope，负责人 $leader：个人范围生效",
    ({ positionScope, personalScope, leader }) => {
      const p = mergePermissions({ scope: positionScope, points: ["account_edit"] }, leader, {
        scope: personalScope,
      });
      expect(p.scope).toBe(personalScope);
      expect([...p.points]).toEqual(["account_edit"]);
    },
  );

  it.each([undefined, null])("个人范围为 %s 时继承通用范围，个人操作权限独立生效", (scope) => {
    const p = mergePermissions(role, true, { scope, points: [] });
    expect(p.scope).toBe("team");
    expect(p.points.size).toBe(0);
  });

  it("岗位调整不覆盖个人定制，移除个人设置后恢复通用范围", () => {
    const personal = { scope: "self" as Scope };
    expect(mergePermissions({ scope: "team", points: [] }, true, personal).scope).toBe("self");
    expect(mergePermissions({ scope: "all", points: [] }, true, personal).scope).toBe("self");
    expect(mergePermissions({ scope: "all", points: [] }, true, null).scope).toBe("all");
  });

  it("override.points = undefined → 沿用岗位默认点集", () => {
    const p = mergePermissions(role, false, { scope: "all" });
    expect([...p.points].sort()).toEqual(["account_edit", "schedule_edit"]);
  });

  it("override.points = null → 同样沿用岗位默认（显式不覆盖）", () => {
    const p = mergePermissions(role, false, { points: null });
    expect([...p.points].sort()).toEqual(["account_edit", "schedule_edit"]);
  });

  it("override.points = 数组 → 整体替换（可收紧）", () => {
    const p = mergePermissions(role, false, { points: ["account_edit"] });
    expect([...p.points]).toEqual(["account_edit"]);
    expect(p.points.has("schedule_edit")).toBe(false);
  });

  it("override.points = [] → 清空该板块全部点", () => {
    const p = mergePermissions(role, false, { points: [] });
    expect(p.points.size).toBe(0);
  });

  it("override.points 可扩权（替换语义下给更多点）", () => {
    const p = mergePermissions(role, false, {
      points: ["account_edit", "schedule_edit", "delete_review"],
    });
    expect(p.points.has("delete_review")).toBe(true);
  });

  it("空 role + no dept_leader + null override → 全空", () => {
    const p = mergePermissions({ scope: "none", points: [] }, false, null);
    expect(p.scope).toBe("none");
    expect(p.points.size).toBe(0);
  });

  it("dept_leader true + override scope=all stays at all", () => {
    const p = mergePermissions(role, true, { scope: "all" });
    expect(p.scope).toBe("all");
  });
});

describe("isModuleVisible & resolveVisibleModulesFromRows", () => {
  it("goals 必须同时满足 scope !== none 且包含 view 权限点", () => {
    expect(isModuleVisible("goals", { scope: "self", points: new Set(["view"]) })).toBe(true);
    expect(isModuleVisible("goals", { scope: "self", points: new Set(["fill"]) })).toBe(false);
    expect(isModuleVisible("goals", { scope: "none", points: new Set(["view"]) })).toBe(false);
  });

  it("普通模块满足 scope !== none 或有任意权限点即可见", () => {
    expect(isModuleVisible("dashboard", { scope: "self", points: new Set() })).toBe(true);
    expect(isModuleVisible("dashboard", { scope: "none", points: new Set(["export"]) })).toBe(true);
    expect(isModuleVisible("dashboard", { scope: "none", points: new Set() })).toBe(false);
  });

  it("按岗位优先、回退其他、考勤默认可见、个人覆盖优先批量计算可见模块", () => {
    const visible = resolveVisibleModulesFromRows({
      position: "运营",
      isDeptLeader: false,
      roleRows: [
        { position: "运营", module: "dashboard", scope: "team", points: [] },
        { position: "其他", module: "dashboard", scope: "none", points: [] },
        { position: "其他", module: "courses", scope: "self", points: [] },
        { position: "运营", module: "goals", scope: "self", points: ["fill"] },
        { position: "运营", module: "anchors", scope: "self", points: [] },
      ],
      overrideRows: [
        // 收窄 anchors 到 none 且无 points → 不可见
        { module: "anchors", scope: "none", points: [] },
        // 给 goals 补上 view → 可见
        { module: "goals", scope: null, points: ["view"] },
      ],
    });

    expect(visible.has("dashboard")).toBe(true);
    expect(visible.has("courses")).toBe(true);
    expect(visible.has("goals")).toBe(true);
    expect(visible.has("attendance")).toBe(true);
    expect(visible.has("anchors")).toBe(false);
    expect(visible.has("crawler")).toBe(false);
  });

  it("部门主管默认将非 goals 模块升级为 team 从而可见，但个人 override=none 仍可隐藏", () => {
    const visible = resolveVisibleModulesFromRows({
      position: "其他",
      isDeptLeader: true,
      roleRows: [],
      overrideRows: [{ module: "crawler", scope: "none", points: [] }],
    });

    expect(visible.has("dashboard")).toBe(true);
    expect(visible.has("crawler")).toBe(false);
    // goals 无 view 权限点仍不可见
    expect(visible.has("goals")).toBe(false);
  });
});
