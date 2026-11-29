import "server-only";
import { getCurrentDingtalkUser } from "@/lib/auth/page-auth";
import { AppError } from "@/lib/errors";
import { resolveDashboardScope } from "./scope";
import { queryWorkbenchRanking } from "./queries";
import { isHistoricalDateRange, scopeCacheKey, withT1Cache } from "./t1-cache";
import { WorkbenchRankingFilters } from "./workbench-ranking-types";

export async function getWorkbenchRanking(input: unknown, options?: { bypassCache?: boolean }) {
  const actor = await getCurrentDingtalkUser();
  if (actor.kind !== "ok")
    throw new AppError("AUTH_REQUIRED", "请先登录有效账号", actor.kind === "unauth" ? 401 : 403);
  const parsed = WorkbenchRankingFilters.safeParse(input);
  if (!parsed.success)
    throw new AppError("INVALID_FILTERS", parsed.error.issues[0]?.message ?? "筛选条件无效", 400);
  const scope = actor.isEmergency
    ? { kind: "all" as const }
    : await resolveDashboardScope(actor.dingtalkUserId);
  if (scope.kind === "reject") throw new AppError("FORBIDDEN", "暂无直播业务数据查看权限", 403);
  const { project, metric, date_from, date_to } = parsed.data;
  return withT1Cache({
    key: `ranking:${scopeCacheKey(scope)}:${project}:${metric}:${date_from}:${date_to}`,
    enabled: isHistoricalDateRange(date_to),
    bypass: options?.bypassCache,
    load: () => queryWorkbenchRanking(parsed.data, scope),
  });
}
