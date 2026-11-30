"use server";

import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { requirePoint } from "@/lib/admin-guard";
import { writeAuditLog } from "@/lib/audit";
import { clearBuyuOverviewCache } from "@/modules/buyu/overview-cache";
// Import the queue module directly. The crawler server barrel also re-exports
// Puppeteer-backed adapters, which cannot be statically analyzed by Next's
// production webpack build when pulled into a Server Action.
// eslint-disable-next-line import/no-restricted-paths -- Keep this Server Action free of Puppeteer adapters.
import { enqueue, JOB_NAMES } from "@/modules/crawler/queue";

const DAILY_IMPORT_SINGLETON_KEY = "dingtalk-placement-daily-import";

export async function triggerBuyuDailyPlacementImport(): Promise<{
  ok: boolean;
  jobId?: string;
  error?: string;
}> {
  try {
    const { userId } = await requirePoint("placement", "upload");
    let jobId = await enqueue(
      JOB_NAMES.SYNC_DINGTALK_PLACEMENT_DAILY,
      {},
      { singletonKey: DAILY_IMPORT_SINGLETON_KEY },
    );
    // 若因 singletonKey 已有在途任务导致 enqueue 返回 null，仅复用同队列同 singleton_key 的在途任务 ID
    if (!jobId) {
      const activeRows = await db.execute(sql`
        SELECT id::text AS id
        FROM pgboss.job
        WHERE name = ${JOB_NAMES.SYNC_DINGTALK_PLACEMENT_DAILY}
          AND singleton_key = ${DAILY_IMPORT_SINGLETON_KEY}
          AND state IN ('created', 'retry', 'active')
        ORDER BY created_on DESC
        LIMIT 1
      `);
      jobId = (activeRows as unknown as { id?: string }[])[0]?.id ?? null;
    }
    if (!jobId) {
      return { ok: false, error: "未能确认拉取任务是否入队，请稍后重试" };
    }
    await writeAuditLog({
      user_id: userId,
      action: "DINGTALK_PLACEMENT_DAILY_MANUAL_TRIGGER",
      target_type: "crawler_job",
      target_id: jobId,
      after: { job_name: JOB_NAMES.SYNC_DINGTALK_PLACEMENT_DAILY },
    });
    return { ok: true, jobId };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "提交拉取任务失败" };
  }
}

export type BuyuImportJobState =
  | "created"
  | "retry"
  | "active"
  | "completed"
  | "failed"
  | "cancelled"
  | "unknown";

export async function getBuyuDailyPlacementImportStatus(jobId: string): Promise<{
  ok: boolean;
  state: BuyuImportJobState;
  detail?: string | null;
  error?: string;
}> {
  try {
    await requirePoint("placement", "upload");
    if (!jobId || !/^[0-9a-f-]{36}$/i.test(jobId)) {
      return { ok: false, state: "unknown", error: "缺少有效任务编号" };
    }
    const jobName = JOB_NAMES.SYNC_DINGTALK_PLACEMENT_DAILY;
    const rows = await db.execute(sql`
      SELECT state, output::text AS output_text
      FROM pgboss.job
      WHERE id = ${jobId}::uuid AND name = ${jobName}
      UNION ALL
      SELECT state, output::text AS output_text
      FROM pgboss.archive
      WHERE id = ${jobId}::uuid AND name = ${jobName}
      LIMIT 1
    `);
    const row = (rows as unknown as { state?: string; output_text?: string | null }[])[0];
    const rawState = row?.state;
    const validStates: BuyuImportJobState[] = [
      "created",
      "retry",
      "active",
      "completed",
      "failed",
      "cancelled",
    ];
    let state: BuyuImportJobState =
      rawState && validStates.includes(rawState as BuyuImportJobState)
        ? (rawState as BuyuImportJobState)
        : "unknown";
    let detail: string | null = null;
    if (row?.output_text) {
      try {
        const parsed = JSON.parse(row.output_text) as Record<string, unknown>;
        const imported = Array.isArray(parsed.imported) ? parsed.imported : null;
        const skipped = Array.isArray(parsed.skipped) ? parsed.skipped : null;
        const failed = Array.isArray(parsed.failed)
          ? parsed.failed.map((item) => String(item))
          : null;
        if (state === "completed" && (imported || skipped || failed)) {
          const importedCount = imported?.length ?? 0;
          const skippedCount = skipped?.length ?? 0;
          const failedList = failed ?? [];
          if (failedList.length > 0 || importedCount + skippedCount === 0) {
            state = "failed";
            detail = failedList.length > 0 ? failedList.join("；") : "未拉取到任何有效日报";
          } else {
            detail = `新导入 ${importedCount} 份，已存在跳过 ${skippedCount} 份`;
          }
        } else if (typeof parsed.message === "string") {
          detail = parsed.message;
        } else if (typeof parsed.error === "string") {
          detail = parsed.error;
        }
      } catch {
        detail = row.output_text.slice(0, 120);
      }
    }
    if (state === "completed") {
      clearBuyuOverviewCache();
    }
    return { ok: true, state, detail };
  } catch (error) {
    return {
      ok: false,
      state: "unknown",
      error: error instanceof Error ? error.message : "查询拉取状态失败",
    };
  }
}
