import { BUYU_REPORT_COLUMNS } from "@/modules/buyu";
import {
  beginBuyuOverviewCacheWrite,
  commitBuyuOverviewCacheWrite,
  finishBuyuOverviewCacheWrite,
  getBuyuOverviewCache,
} from "@/modules/buyu/overview-cache";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { getCurrentDingtalkUser } from "@/lib/auth/page-auth";
import { resolvePermission } from "@/modules/permissions/server";
import { resolvePlacementScope } from "@/modules/placement/server";

const DATASETS = [
  { id: "product_buyu", label: "3D" },
  { id: "product_ue4", label: "UE4" },
  { id: "product_urp", label: "URP" },
] as const;

const DATASET_IDS = DATASETS.map((item) => item.id);

function normalizeReportKey(value: string): string {
  return value.replace(/[\s\r\n\t]/g, "").trim();
}

const ALL_REPORT_COLUMNS = BUYU_REPORT_COLUMNS.map((label) => ({
  label,
  wanted: normalizeReportKey(label),
}));

const DETAIL_REPORT_COLUMNS = ALL_REPORT_COLUMNS.filter(
  (col) => col.label !== "消耗" && col.label !== "新增",
);

function parseMetricValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = Number(String(value).replace(/[元¥％%,\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function extractReportMetrics(
  raw: unknown,
  columns: { label: string; wanted: string }[],
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  if (!raw || typeof raw !== "object") {
    for (const col of columns) result[col.label] = null;
    return result;
  }
  const normalized = new Map<string, unknown>();
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const norm = normalizeReportKey(key);
    if (!normalized.has(norm)) normalized.set(norm, val);
  }
  for (const col of columns) {
    result[col.label] = parseMetricValue(normalized.get(col.wanted));
  }
  return result;
}

function placementScopeKey(scope: Awaited<ReturnType<typeof resolvePlacementScope>>): string {
  if (scope.kind === "all") return "all";
  if (scope.kind === "reject") return "reject";
  return `ids:${JSON.stringify([...scope.ids].sort())}`;
}

function dateIsValid(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function scopeSql(
  scope: Awaited<ReturnType<typeof resolvePlacementScope>>,
  column = sql`p.attributed_dingtalk_user_id`,
) {
  if (scope.kind === "all") return sql``;
  if (scope.kind === "reject" || scope.ids.length === 0) return sql`AND FALSE`;
  return sql`AND ${column} = ANY(ARRAY[${sql.join(
    scope.ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::text[])`;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const currentUser = await getCurrentDingtalkUser();
  if (currentUser.kind === "unauth")
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (currentUser.kind === "user_not_synced") {
    return NextResponse.json({ error: "AUTH_USER_NOT_SYNCED" }, { status: 403 });
  }

  const searchParams = request.nextUrl.searchParams;
  const from = searchParams.get("date_from");
  const to = searchParams.get("date_to");
  if (!dateIsValid(from) || !dateIsValid(to) || from > to) {
    return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
  }
  const placementFromParam = searchParams.get("placement_from");
  const placementFrom = dateIsValid(placementFromParam) ? placementFromParam : from;
  if (placementFrom > from) {
    return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
  }
  const anchorToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
  }).format(new Date());

  const sectionsParam = searchParams.get("sections");
  const needDaily = sectionsParam !== "anchors";
  const needAnchors = sectionsParam !== "daily";

  const [placementScope, anchorPermission] = await Promise.all([
    resolvePlacementScope(currentUser.dingtalkUserId, currentUser.isEmergency, "project_buyu"),
    !needAnchors || currentUser.isEmergency
      ? Promise.resolve(null)
      : resolvePermission(currentUser.dingtalkUserId, "live_anchor"),
  ]);
  if (placementScope.kind === "reject") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  const canReadAnchors =
    needAnchors && (currentUser.isEmergency || anchorPermission?.scope !== "none");
  const bypassCache = searchParams.get("refresh") === "1";
  const sectionKey =
    sectionsParam === "daily" || sectionsParam === "anchors" ? sectionsParam : "all";
  const cacheKey = `${sectionKey}|${placementScopeKey(placementScope)}|${canReadAnchors ? 1 : 0}|${from}|${to}|${placementFrom}|${anchorToday}`;

  if (!bypassCache) {
    const cached = getBuyuOverviewCache(cacheKey);
    if (cached !== undefined) {
      return NextResponse.json(cached);
    }
  }
  const writeVersion = beginBuyuOverviewCacheWrite(cacheKey);

  try {
    // 捕鱼直播只使用完整的累计日报。日志表保留每日快照，汇总卡片按直播账号最后日期汇总；
    // 小时投放表 placement_row 由投放数据板块单独使用。
    // 按需并发查询：sections=daily 只查日报；sections=anchors 只查主播/运营/绑定。
    const [dailyReportRows, anchors, anchorDaily, accounts, anchorAccounts, operators] =
      await Promise.all([
        needDaily
          ? db.execute(sql`
              WITH latest_daily AS (
                SELECT DISTINCT ON (c.dataset_id, c.live_account_id, c.subaccount_name, c.date)
                  c.dataset_id,
                  c.live_account_id,
                  c.subaccount_name,
                  c.date,
                  c.hour,
                  c.cost_yuan::float AS cost,
                  c.activations::int AS additions,
                  c.payment_yuan::float AS payment,
                  c.raw,
                  a.account_name
                FROM placement_cumulative_raw c
                LEFT JOIN live_account a ON a.id = c.live_account_id
                WHERE c.date BETWEEN ${placementFrom} AND ${to}
                  AND c.raw ? '_source_sheet'
                  AND c.dataset_id IN (${sql.join(
                    DATASET_IDS.map((id) => sql`${id}`),
                    sql`, `,
                  )})
                  ${scopeSql(placementScope, sql`a.agent_dingtalk_user_id`)}
                ORDER BY c.dataset_id, c.live_account_id, c.subaccount_name, c.date, c.hour DESC
              )
              SELECT
                c.dataset_id,
                c.live_account_id,
                c.account_name,
                c.date,
                c.cost,
                c.additions,
                c.payment,
                c.raw
              FROM latest_daily c
              ORDER BY c.date DESC, c.dataset_id, c.account_name
            `)
          : Promise.resolve([]),
        canReadAnchors
          ? db.execute(sql`
            WITH today_sessions AS (
              SELECT
                l.id,
                l.anchor_dingtalk_user_id,
                l.start_at,
                l.end_at,
                l.duration_seconds,
                ROW_NUMBER() OVER (PARTITION BY l.anchor_dingtalk_user_id ORDER BY l.start_at DESC) AS rn
              FROM live_session_log l
              WHERE l.start_at >= (${anchorToday}::date::timestamp AT TIME ZONE 'Asia/Shanghai')
                AND l.start_at < ((${anchorToday}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')
            ),
            anchor_stats AS (
              SELECT
                anchor_dingtalk_user_id,
                COUNT(DISTINCT id)::int AS session_count,
                COALESCE(SUM(duration_seconds), 0)::bigint AS duration_seconds,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'start', to_char(start_at AT TIME ZONE 'Asia/Shanghai', 'HH24:MI'),
                      'end', to_char(COALESCE(end_at, start_at + interval '4 hours') AT TIME ZONE 'Asia/Shanghai', 'HH24:MI')
                    ) ORDER BY start_at DESC
                  ) FILTER (WHERE rn <= 8),
                  '[]'::json
                ) AS schedule_slots
              FROM today_sessions
              GROUP BY anchor_dingtalk_user_id
            )
            SELECT
              la.business_line,
              la.dingtalk_user_id,
              COALESCE(du.name, la.external_name, '未配置姓名') AS name,
              la.employment_type,
              la.work_status,
              COALESCE(s.schedule_slots, '[]'::json) AS schedule_slots,
              COALESCE(s.session_count, 0)::int AS session_count,
              COALESCE(s.duration_seconds, 0)::bigint AS duration_seconds
            FROM live_anchor la
            LEFT JOIN dingtalk_user du ON du.user_id = la.dingtalk_user_id
            LEFT JOIN anchor_stats s ON s.anchor_dingtalk_user_id = la.dingtalk_user_id
            WHERE la.business_line IN ('捕鱼大作战', '途游休闲捕鱼', '电玩捕鱼')
            ORDER BY la.business_line, la.work_status, name
          `)
          : Promise.resolve([]),
        sectionKey === "all" && canReadAnchors
          ? db.execute(sql`
            SELECT
              la.business_line,
              ${anchorToday}::date AS date,
              COUNT(DISTINCT l.anchor_dingtalk_user_id)::int AS active,
              COALESCE(SUM(l.duration_seconds), 0)::bigint AS duration_seconds
            FROM live_session_log l
            INNER JOIN live_account a ON a.id = l.live_account_id
            INNER JOIN live_anchor la ON la.dingtalk_user_id = l.anchor_dingtalk_user_id
            WHERE a.product IN ('捕鱼大作战', '途游休闲捕鱼', '电玩捕鱼')
              AND l.start_at >= (${anchorToday}::date::timestamp AT TIME ZONE 'Asia/Shanghai')
              AND l.start_at < ((${anchorToday}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')
            GROUP BY la.business_line
            ORDER BY la.business_line
          `)
          : Promise.resolve([]),
        sectionKey === "all"
          ? db.execute(sql`
              SELECT
                a.id,
                a.account_name,
                a.product,
                a.platform,
                a.platform_account_id,
                a.platform_uid,
                a.avatar,
                a.phone_index,
                a.placement_label,
                a.live_status,
                r.room_no,
                COALESCE(du.name, '未配置') AS agent_name,
                du.title AS agent_title,
                0::float AS month_cost,
                NULL::float AS month_roi
              FROM live_account a
              LEFT JOIN live_room r ON r.id = a.room_id
              LEFT JOIN dingtalk_user du ON du.user_id = a.agent_dingtalk_user_id
              WHERE a.product IN ('捕鱼大作战', '途游休闲捕鱼', '电玩捕鱼')
              ORDER BY a.product, a.account_name
            `)
          : Promise.resolve([]),
        canReadAnchors
          ? db.execute(sql`
            SELECT
              b.dingtalk_user_id AS user_id,
              a.id AS account_id,
              a.account_name,
              a.platform,
              a.platform_account_id,
              a.platform_uid,
              a.avatar,
              a.phone_index,
              r.room_no,
              b.time_slots,
              b.effective_from,
              b.effective_to
            FROM account_anchor_default b
            INNER JOIN live_account a ON a.id = b.account_id
            LEFT JOIN live_room r ON r.id = a.room_id
            WHERE a.product IN ('捕鱼大作战', '途游休闲捕鱼', '电玩捕鱼')
              AND b.effective_from <= ${anchorToday}
              AND (b.effective_to IS NULL OR b.effective_to >= ${anchorToday})
            ORDER BY b.dingtalk_user_id, a.product, a.account_name
          `)
          : Promise.resolve([]),
        needAnchors
          ? db.execute(sql`
              SELECT
                a.agent_dingtalk_user_id AS user_id,
                COALESCE(du.name, '未配置') AS name,
                du.title,
                COUNT(*)::int AS account_count,
                COUNT(*) FILTER (WHERE a.live_status = 'living')::int AS living_count
              FROM live_account a
              LEFT JOIN dingtalk_user du ON du.user_id = a.agent_dingtalk_user_id
              WHERE a.product IN ('捕鱼大作战', '途游休闲捕鱼', '电玩捕鱼')
              GROUP BY a.agent_dingtalk_user_id, du.name, du.title
              ORDER BY account_count DESC, name
            `)
          : Promise.resolve([]),
      ]);

    const normalizeDate = (value: unknown): string => {
      if (value instanceof Date) return value.toISOString().slice(0, 10);
      return String(value ?? "").slice(0, 10);
    };
    const monthSummaryForDate = (raw: unknown, date: string): unknown => {
      if (!raw || typeof raw !== "object") return null;
      const record = raw as Record<string, unknown>;
      const summaries = record._summary_months;
      if (summaries && typeof summaries === "object") {
        const summary = (summaries as Record<string, unknown>)[date.slice(0, 7)];
        if (summary && typeof summary === "object") return summary;
      }
      // 兼容重新导入前的旧行；部署后重新拉日报会填充 _summary_months。
      return record._summary_month ?? null;
    };
    const dailyMap = new Map<
      string,
      {
        dataset_id: string;
        live_account_id: string;
        account_name: string | null;
        date: string;
        cost: number;
        additions: number;
        payment: number;
        raw: Record<string, unknown> | null;
      }
    >();
    for (const source of dailyReportRows as unknown as Record<string, unknown>[]) {
      const date = normalizeDate(source.date);
      const key = `${source.dataset_id}|${source.live_account_id}|${date}`;
      const current = dailyMap.get(key);
      if (!current) {
        dailyMap.set(key, {
          dataset_id: String(source.dataset_id),
          live_account_id: String(source.live_account_id),
          account_name: source.account_name == null ? null : String(source.account_name),
          date,
          cost: Number(source.cost ?? 0),
          additions: Number(source.additions ?? 0),
          payment: Number(source.payment ?? 0),
          raw: (source.raw as Record<string, unknown> | null) ?? null,
        });
      } else {
        current.cost += Number(source.cost ?? 0);
        current.additions += Number(source.additions ?? 0);
        current.payment += Number(source.payment ?? 0);
      }
    }
    const latestReportDateByDataset = new Map<string, string>();
    for (const row of dailyMap.values()) {
      const current = latestReportDateByDataset.get(row.dataset_id);
      if (!current || row.date > current) latestReportDateByDataset.set(row.dataset_id, row.date);
    }
    const reportAccounts = new Map<string, { dataset_id: string; account_name: string | null }>();
    const latestAccountRows = new Map<
      string,
      typeof dailyMap extends Map<string, infer T> ? T : never
    >();
    for (const row of dailyMap.values()) {
      const acctKey = `${row.dataset_id}|${row.live_account_id}`;
      if (row.date === latestReportDateByDataset.get(row.dataset_id)) {
        reportAccounts.set(acctKey, {
          dataset_id: row.dataset_id,
          account_name: row.account_name,
        });
      }
      const current = latestAccountRows.get(acctKey);
      if (!current || row.date > current.date) latestAccountRows.set(acctKey, row);
    }
    const summary = DATASETS.map((item) => {
      const rows = [...latestAccountRows.values()].filter((row) => row.dataset_id === item.id);
      const cost = rows.reduce((total, row) => total + row.cost, 0);
      const additions = rows.reduce((total, row) => total + row.additions, 0);
      return {
        id: item.id,
        label: item.label,
        cost,
        additions,
        cpi: additions > 0 ? cost / additions : null,
      };
    });

    const summaryCache = new WeakMap<object, Record<string, number | null>>();
    const summaryMetrics = (raw: unknown): Record<string, number | null> | undefined => {
      if (!raw || typeof raw !== "object") return undefined;
      const existing = summaryCache.get(raw);
      if (existing) return existing;
      const parsed = extractReportMetrics(raw, ALL_REPORT_COLUMNS);
      summaryCache.set(raw, parsed);
      return parsed;
    };

    const labels = new Map<string, string>(DATASETS.map((item) => [item.id, item.label]));

    const payload = {
      summary,
      daily: [...dailyMap.values()].map((row) => ({
        product: labels.get(row.dataset_id) ?? row.dataset_id,
        datasetId: row.dataset_id,
        accountId: row.live_account_id,
        accountName: row.account_name,
        date: row.date,
        cost: row.cost,
        additions: row.additions,
        cpi: row.additions > 0 ? row.cost / row.additions : null,
        payment: row.payment,
        realtimeRoi: row.cost > 0 ? row.payment / row.cost : null,
        reportMetrics: extractReportMetrics(row.raw, DETAIL_REPORT_COLUMNS),
        summaryMetrics: {
          year: summaryMetrics(
            row.raw && typeof row.raw._summary_year === "object" ? row.raw._summary_year : null,
          ),
          month: summaryMetrics(monthSummaryForDate(row.raw, row.date)),
        },
      })),
      accountOptions: [...reportAccounts.entries()].map(([key, row]) => ({
        id: key.split("|")[1],
        accountId: key.split("|")[1],
        product: labels.get(String(row.dataset_id)) ?? String(row.dataset_id),
        name: String(row.account_name ?? "未绑定账号"),
      })),
      anchors: (anchors as unknown as Record<string, unknown>[]).map((row) => ({
        product: row.business_line,
        userId: row.dingtalk_user_id,
        name: row.name,
        employmentType: row.employment_type,
        workStatus: row.work_status,
        scheduleSlots: row.schedule_slots ?? [],
        sessionCount: Number(row.session_count ?? 0),
        durationSeconds: Number(row.duration_seconds ?? 0),
      })),
      anchorDaily: (anchorDaily as unknown as Record<string, unknown>[]).map((row) => ({
        product: row.business_line,
        date: row.date,
        active: Number(row.active ?? 0),
        durationHours: Number(row.duration_seconds ?? 0) / 3600,
      })),
      operators: (operators as unknown as Record<string, unknown>[]).map((row) => ({
        userId: row.user_id,
        name: row.name,
        title: row.title,
        accountCount: Number(row.account_count ?? 0),
        livingCount: Number(row.living_count ?? 0),
      })),
      accounts: (accounts as unknown as Record<string, unknown>[]).map((row) => ({
        id: row.id,
        product: row.product,
        accountName: row.account_name,
        platform: row.platform,
        platformAccountId: row.platform_account_id,
        platformUid: row.platform_uid,
        avatar: row.avatar,
        phoneIndex: row.phone_index,
        placementLabel: row.placement_label,
        liveStatus: row.live_status,
        roomNo: row.room_no,
        agentName: row.agent_name,
        agentTitle: row.agent_title,
        monthCost: Number(row.month_cost ?? 0),
        monthRoi: row.month_roi == null ? null : Number(row.month_roi),
      })),
      anchorAccounts: (anchorAccounts as unknown as Record<string, unknown>[]).map((row) => ({
        userId: row.user_id,
        accountId: row.account_id,
        accountName: row.account_name,
        platform: row.platform,
        platformAccountId: row.platform_account_id,
        platformUid: row.platform_uid,
        avatar: row.avatar,
        phoneIndex: row.phone_index,
        roomNo: row.room_no,
        timeSlots: row.time_slots,
        effectiveFrom: row.effective_from,
        effectiveTo: row.effective_to,
      })),
    };

    commitBuyuOverviewCacheWrite(cacheKey, writeVersion, payload);

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[/api/projects/buyu/overview]", error);
    return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
  } finally {
    finishBuyuOverviewCacheWrite(cacheKey, writeVersion);
  }
}
