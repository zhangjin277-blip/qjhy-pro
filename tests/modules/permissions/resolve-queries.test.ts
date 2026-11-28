import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  auth_permission_override,
  auth_super_admin,
  dept_leader,
  dingtalk_user,
  role_default_permission,
  user_position_override,
} from "@/db/schema";
import { MODULE_KEYS, type ModuleKey } from "@/modules/permissions/modules";
import type { Scope } from "@/modules/permissions/types";

interface MockDbState {
  users: { user_id: string; title: string | null; active: boolean; is_external: boolean }[];
  superAdmins: { user_id: string }[];
  positionOverrides: { user_id: string; position: string }[];
  deptLeaders: { user_id: string; dept_id: number }[];
  overrides: {
    user_id: string;
    module: string;
    scope: Scope | null;
    points: string[] | null;
    reason: string | null;
    expires_at: Date | null;
    delegated_user_ids: string[] | null;
  }[];
  roleDefaults: { position: string; module: string; scope: Scope; points: string[] }[];
}

interface RecordedQuery {
  table: unknown;
  joined: unknown | null;
  hasWhere: boolean;
}

const recordedQueries: RecordedQuery[] = [];
let mockState: MockDbState;
let currentModuleFilter: string | null = null;

function createEmptyState(): MockDbState {
  return {
    users: [],
    superAdmins: [],
    positionOverrides: [],
    deptLeaders: [],
    overrides: [],
    roleDefaults: [],
  };
}

function resolveTableRows(table: unknown, joined: unknown | null): unknown[] {
  const now = Date.now();
  if (table === auth_super_admin && joined === dingtalk_user) {
    return mockState.superAdmins.filter((grant) =>
      mockState.users.some((u) => u.user_id === grant.user_id && u.active && !u.is_external),
    );
  }
  if (table === dingtalk_user) {
    return mockState.users;
  }
  if (table === user_position_override) {
    return mockState.positionOverrides;
  }
  if (table === dept_leader) {
    return mockState.deptLeaders;
  }
  if (table === auth_permission_override) {
    return mockState.overrides.filter((row) => {
      const notExpired = row.expires_at === null || row.expires_at.getTime() > now;
      if (!notExpired) return false;
      return currentModuleFilter ? row.module === currentModuleFilter : true;
    });
  }
  if (table === role_default_permission) {
    return mockState.roleDefaults.filter((row) =>
      currentModuleFilter ? row.module === currentModuleFilter : true,
    );
  }
  throw new Error("Unexpected table queried in resolve-queries.test.ts");
}

vi.mock("@/db/client", () => ({
  db: {
    select: () => ({
      from: (table: unknown) => {
        let joined: unknown | null = null;
        const chain = {
          innerJoin: (joinTable: unknown) => {
            joined = joinTable;
            return chain;
          },
          where: () => {
            recordedQueries.push({ table, joined, hasWhere: true });
            return Promise.resolve(resolveTableRows(table, joined));
          },
        };
        return chain;
      },
    }),
  },
}));

import {
  isModuleVisible,
  resolveLayoutPermissions,
  resolvePermission,
  resolveVisibleModules,
} from "@/modules/permissions/resolve";

describe("resolveLayoutPermissions / resolveVisibleModules 查询层回归", () => {
  beforeEach(() => {
    recordedQueries.length = 0;
    mockState = createEmptyState();
    currentModuleFilter = null;
  });

  it("缺失用户仅执行 2 次查询即短路返回空集合", async () => {
    const result = await resolveLayoutPermissions("u_missing");

    expect(result.isSuperAdmin).toBe(false);
    expect(result.visibleModules.size).toBe(0);
    expect(recordedQueries).toHaveLength(2);
    expect(recordedQueries.map((q) => q.table)).toEqual([dingtalk_user, auth_super_admin]);
  });

  it("超级管理员仅执行 2 次查询即短路返回全量模块", async () => {
    mockState.users.push({
      user_id: "u_admin",
      title: "负责人",
      active: true,
      is_external: false,
    });
    mockState.superAdmins.push({ user_id: "u_admin" });

    const result = await resolveLayoutPermissions("u_admin");

    expect(result.isSuperAdmin).toBe(true);
    expect(result.visibleModules).toEqual(new Set(MODULE_KEYS));
    expect(recordedQueries).toHaveLength(2);
    expect(recordedQueries.map((q) => q.table)).toEqual([dingtalk_user, auth_super_admin]);
  });

  it("普通用户固定执行 6 次查询，覆盖岗位覆盖、过期个人覆盖过滤，且与逐模块 resolvePermission 结果一致", async () => {
    mockState.users.push({
      user_id: "u_ops",
      title: "普通员工",
      active: true,
      is_external: false,
    });
    // 岗位覆盖应优先于 dingtalk_user.title
    mockState.positionOverrides.push({ user_id: "u_ops", position: "运营" });
    mockState.roleDefaults.push(
      { position: "运营", module: "dashboard", scope: "team", points: [] },
      { position: "其他", module: "courses", scope: "self", points: [] },
      { position: "运营", module: "anchors", scope: "self", points: [] },
      { position: "运营", module: "goals", scope: "self", points: ["fill"] },
      { position: "运营", module: "crawler", scope: "none", points: [] },
    );
    mockState.overrides.push(
      // 未过期覆盖：收窄 anchors 为 none
      {
        user_id: "u_ops",
        module: "anchors",
        scope: "none",
        points: [],
        reason: "临时回收",
        expires_at: new Date(Date.now() + 3600_000),
        delegated_user_ids: null,
      },
      // 永久覆盖：给 goals 补上 view 权限点
      {
        user_id: "u_ops",
        module: "goals",
        scope: null,
        points: ["view"],
        reason: "开通目标查看",
        expires_at: null,
        delegated_user_ids: null,
      },
      // 已过期覆盖：不应生效（crawler 仍不可见）
      {
        user_id: "u_ops",
        module: "crawler",
        scope: "all",
        points: ["run_jobs"],
        reason: "已过期授权",
        expires_at: new Date(Date.now() - 3600_000),
        delegated_user_ids: null,
      },
    );

    const layoutResult = await resolveLayoutPermissions("u_ops");

    expect(layoutResult.isSuperAdmin).toBe(false);
    // 精确断言：2 (user + superAdmin) + 3 (posOverride + deptLeader + overrides) + 1 (roleDefaults) = 6
    expect(recordedQueries).toHaveLength(6);
    expect(recordedQueries.every((q) => q.hasWhere)).toBe(true);
    expect(layoutResult.visibleModules.has("dashboard")).toBe(true);
    expect(layoutResult.visibleModules.has("courses")).toBe(true);
    expect(layoutResult.visibleModules.has("goals")).toBe(true);
    expect(layoutResult.visibleModules.has("attendance")).toBe(true);
    expect(layoutResult.visibleModules.has("anchors")).toBe(false);
    expect(layoutResult.visibleModules.has("crawler")).toBe(false);

    // 校验 resolveVisibleModules 与逐模块 resolvePermission 计算结果完全一致
    const expectedVisible = new Set<ModuleKey>();
    for (const moduleKey of MODULE_KEYS) {
      currentModuleFilter = moduleKey;
      const perm = await resolvePermission("u_ops", moduleKey);
      if (isModuleVisible(moduleKey, perm)) {
        expectedVisible.add(moduleKey);
      }
    }
    currentModuleFilter = null;
    const batchVisible = await resolveVisibleModules("u_ops");
    expect(batchVisible).toEqual(expectedVisible);
  });
});
