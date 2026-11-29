import { redirect } from "next/navigation";

import { AppError } from "@/lib/errors";
import {
  getPerformanceScoreStatistics,
  resolvePerformanceAccess,
} from "@/modules/people-performance/server";

import { PerformanceStatisticsClient } from "./_components/performance-statistics-client";

export default async function PerformanceStatisticsPage() {
  let access;
  try {
    access = await resolvePerformanceAccess();
  } catch (error) {
    if (error instanceof AppError && error.httpStatus === 401) redirect("/login");
    return (
      <div className="p-8 text-sm text-muted-foreground">
        {error instanceof AppError ? error.message : "当前钉钉账号未同步。"}
      </div>
    );
  }
  if (access.scope === "none" && !access.manageProfiles && !access.calibrate && !access.manageAll) {
    return <div className="p-8 text-sm text-muted-foreground">暂无人员绩效板块权限。</div>;
  }

  const rows = await getPerformanceScoreStatistics(access);
  return <PerformanceStatisticsClient rows={rows} />;
}
