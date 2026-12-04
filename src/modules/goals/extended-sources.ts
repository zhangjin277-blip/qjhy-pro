import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import type { GoalAccountValue, GoalBinding } from "./types";
import type { SourceValue } from "./source-rules";
import type { GoalAccountOption } from "./sources";

export interface ExtendedSourceScope {
  full: boolean;
  userIds: string[];
}

function oneOf(column: SQL, values: string[]): SQL {
  return values.length
    ? sql`${column} IN (${sql.join(
        values.map((id) => sql`${id}`),
        sql`, `,
      )})`
    : sql`false`;
}

// ─── 1. 剪辑工作台（editing）──────────────────────────────────────────────────

export async function editingAccountsForScope(
  scope: ExtendedSourceScope,
  departmentId: string | null,
): Promise<GoalAccountOption[]> {
  const rows = await db.execute(sql`
    WITH editors AS (
      SELECT DISTINCT editor_user_id AS user_id
      FROM editing_task
      WHERE deleted_at IS NULL AND editor_user_id IS NOT NULL
      UNION
      SELECT du.user_id
      FROM dingtalk_user du
      JOIN dingtalk_dept d ON du.dept_ids ? d.dept_id
      WHERE du.active = true AND (d.name LIKE '%剪辑%' OR d.name LIKE '%后期%')
    )
    SELECT du.user_id AS id, du.name,
      jsonb_build_array(du.user_id) AS operator_ids
    FROM editors e
    JOIN dingtalk_user du ON du.user_id = e.user_id
    WHERE du.active = true
      AND ${scope.full ? sql`true` : oneOf(sql`du.user_id`, scope.userIds)}
      AND ${departmentId ? sql`du.dept_ids ? ${departmentId}` : sql`true`}
    ORDER BY du.name, du.user_id
  `);
  return rows as unknown as GoalAccountOption[];
}

function editingProductFilter(product: string): SQL {
  if (product === "editing_buyu") {
    return sql`(COALESCE(pc.category, '') = '捕鱼系' OR la.product ILIKE '%捕鱼%' OR la.product ILIKE '%UE4%' OR la.product ILIKE '%URP%')`;
  }
  if (product === "editing_ddz") {
    return sql`la.product ILIKE '%斗地主%'`;
  }
  if (product === "editing_other") {
    return sql`NOT (COALESCE(pc.category, '') = '捕鱼系' OR la.product ILIKE '%捕鱼%' OR la.product ILIKE '%UE4%' OR la.product ILIKE '%URP%' OR la.product ILIKE '%斗地主%')`;
  }
  return sql`true`;
}

export async function editingValue(
  binding: GoalBinding,
  ids: string[],
  from: string,
  to: string,
  accounts: GoalAccountOption[],
): Promise<SourceValue> {
  if (!ids.length) return { actual: null, as_of: null, note: "所选范围暂无剪辑人员" };
  const productFilter = editingProductFilter(binding.product);
  const isPublishedMetric = binding.field === "published_count";
  const dateExpr = isPublishedMetric
    ? sql`(COALESCE(t.published_at, t.edited_uploaded_at) AT TIME ZONE 'Asia/Shanghai')::date`
    : sql`(t.edited_uploaded_at AT TIME ZONE 'Asia/Shanghai')::date`;
  const rows = (await db.execute(sql`
    SELECT
      t.editor_user_id AS user_id,
      COUNT(*) FILTER (WHERE NOT t.is_disqualified)::int AS valid_count,
      COUNT(*) FILTER (WHERE t.is_disqualified)::int AS disqualified_count,
      COUNT(*)::int AS total_count,
      COUNT(DISTINCT ${dateExpr}) FILTER (WHERE NOT t.is_disqualified)::int AS active_days,
      MAX(${dateExpr})::text AS last_date
    FROM editing_task t
    LEFT JOIN live_account la ON la.id = t.live_account_id
    LEFT JOIN product_config pc ON pc.product_name = la.product
    WHERE t.deleted_at IS NULL
      AND ${oneOf(sql`t.editor_user_id`, ids)}
      AND ${isPublishedMetric ? sql`t.status = 'published'` : sql`t.edited_uploaded_at IS NOT NULL`}
      AND ${dateExpr} BETWEEN ${from}::date AND ${to}::date
      AND ${productFilter}
    GROUP BY t.editor_user_id
  `)) as unknown as {
    user_id: string;
    valid_count: number;
    disqualified_count: number;
    total_count: number;
    active_days: number;
    last_date: string | null;
  }[];

  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  const lastDate = rows.reduce<string | null>(
    (max, r) => (r.last_date && (!max || r.last_date > max) ? r.last_date : max),
    null,
  );

  if (binding.field === "edited_count" || binding.field === "published_count") {
    const total = rows.reduce((sum, r) => sum + Number(r.valid_count ?? 0), 0);
    const account_values: GoalAccountValue[] = accounts.map((a) => {
      const r = byUser.get(a.id);
      const count = Number(r?.valid_count ?? 0);
      return {
        id: a.id,
        name: a.name,
        actual: count,
        as_of: r?.last_date ?? null,
        status: r ? "ready" : "no_record",
        note: r ? `${count}条` : "本期无交片记录，按0计入",
      };
    });
    return {
      actual: total,
      as_of: lastDate ?? to,
      note: `剪辑工作台统计：共 ${total} 条（${rows.length}/${ids.length} 位剪辑师有记录）`,
      account_values,
      account_values_additive: true,
    };
  }

  if (binding.field === "disqualified_rate") {
    const totalTasks = rows.reduce((sum, r) => sum + Number(r.total_count ?? 0), 0);
    const disqualified = rows.reduce((sum, r) => sum + Number(r.disqualified_count ?? 0), 0);
    const account_values: GoalAccountValue[] = accounts.map((a) => {
      const r = byUser.get(a.id);
      const t = Number(r?.total_count ?? 0);
      const d = Number(r?.disqualified_count ?? 0);
      return {
        id: a.id,
        name: a.name,
        actual: t > 0 ? Number(((d / t) * 100).toFixed(2)) : null,
        as_of: r?.last_date ?? null,
        status: t > 0 ? "ready" : "pending",
        note: t > 0 ? `不合格 ${d}/${t} 条` : "本期暂无交片记录",
      };
    });
    if (!totalTasks) {
      return {
        actual: null,
        as_of: null,
        note: "本期暂无交片记录",
        account_values,
        account_values_additive: false,
      };
    }
    const rate = Number(((disqualified / totalTasks) * 100).toFixed(2));
    return {
      actual: rate,
      as_of: lastDate ?? to,
      note: `不合格 ${disqualified} 条 / 总交片 ${totalTasks} 条 = ${rate}%`,
      account_values,
      account_values_additive: false,
    };
  }

  // edited_daily_avg: 有效交片数 ÷ 考勤出勤天数（无考勤记录时按交片活跃天数兜底）
  const attendanceRows = (await db.execute(sql`
    SELECT
      dingtalk_user_id AS user_id,
      SUM(CASE
        WHEN attendance_days > 0 THEN attendance_days::float
        WHEN on_duty_result IN ('Normal','Late','SeriousLate','GraceLate','Early')
          OR off_duty_result IN ('Normal','Early','Late','SeriousLate') THEN 1
        ELSE 0
      END)::float AS work_days
    FROM attendance_record
    WHERE ${oneOf(sql`dingtalk_user_id`, ids)}
      AND work_date BETWEEN ${from} AND ${to}
    GROUP BY dingtalk_user_id
  `)) as unknown as { user_id: string; work_days: number }[];
  const attendanceByUser = new Map(
    attendanceRows.map((r) => [r.user_id, Number(r.work_days ?? 0)]),
  );

  let totalValid = 0;
  let totalDays = 0;
  let usedAttendanceCount = 0;
  const account_values: GoalAccountValue[] = accounts.map((a) => {
    const r = byUser.get(a.id);
    const valid = Number(r?.valid_count ?? 0);
    const attDays = attendanceByUser.get(a.id) ?? 0;
    const activeDays = Number(r?.active_days ?? 0);
    const days = attDays > 0 ? attDays : activeDays;
    if (attDays > 0) usedAttendanceCount += 1;
    totalValid += valid;
    totalDays += days;
    return {
      id: a.id,
      name: a.name,
      actual: days > 0 ? Number((valid / days).toFixed(2)) : null,
      as_of: r?.last_date ?? null,
      status: days > 0 ? "ready" : "pending",
      note:
        days > 0
          ? `有效 ${valid} 条 ÷ ${attDays > 0 ? "考勤出勤" : "交片活跃"} ${Number(days.toFixed(1))} 天`
          : "本期暂无交片与出勤记录",
    };
  });

  if (totalDays <= 0) {
    return {
      actual: null,
      as_of: null,
      note: "本期暂无有效交片与出勤记录",
      account_values,
      account_values_additive: false,
    };
  }
  const avg = Number((totalValid / totalDays).toFixed(2));
  const denomLabel =
    usedAttendanceCount === accounts.length
      ? "考勤出勤"
      : usedAttendanceCount > 0
        ? "出勤/活跃"
        : "交片活跃（未同步考勤）";
  return {
    actual: avg,
    as_of: lastDate ?? to,
    note: `有效交片 ${totalValid} 条 ÷ ${denomLabel} ${Number(totalDays.toFixed(1))} 天 = 日均 ${avg} 条`,
    account_values,
    account_values_additive: false,
  };
}

// ─── 2. AIGC / 漫剧与官号视频（ai_comic）────────────────────────────────────

const AI_COMIC_STATIC_PLATFORMS: Record<string, { id: string; name: string; table: string }> = {
  bilibili: {
    id: "bilibili",
    name: "B站漫剧官号",
    table: "bilibili_ai_comic_video_snapshot",
  },
  kuaishou: {
    id: "kuaishou",
    name: "快手漫剧官号",
    table: "kuaishou_ai_comic_video_snapshot",
  },
  wechat: {
    id: "wechat",
    name: "视频号漫剧官号",
    table: "wechat_ai_comic_video_snapshot",
  },
  xiaohongshu: {
    id: "xiaohongshu",
    name: "小红书漫剧官号",
    table: "xiaohongshu_ai_comic_video_snapshot",
  },
};

export async function aiComicAccountsForScope(product: string): Promise<GoalAccountOption[]> {
  if (product in AI_COMIC_STATIC_PLATFORMS) {
    const p = AI_COMIC_STATIC_PLATFORMS[product];
    return p ? [{ id: p.id, name: p.name }] : [];
  }
  const zhaohuaKeys =
    product === "zhaohua_official" || product === "ai_comic_all"
      ? ((await db.execute(
          sql`SELECT DISTINCT account_key FROM zhaohua_official_video_snapshot ORDER BY account_key`,
        )) as unknown as { account_key: string }[])
      : [];
  const zhaohuaAccounts: GoalAccountOption[] = zhaohuaKeys.map((row) => ({
    id: `zhaohua_official:${row.account_key}`,
    name: `造化官号 · ${row.account_key}`,
  }));
  if (product === "zhaohua_official") {
    return zhaohuaAccounts.length
      ? zhaohuaAccounts
      : [{ id: "zhaohua_official:sun-xiaosheng", name: "造化官号 · sun-xiaosheng" }];
  }
  return [
    ...Object.values(AI_COMIC_STATIC_PLATFORMS).map(({ id, name }) => ({ id, name })),
    ...zhaohuaAccounts,
  ];
}

interface AiComicPlatformAgg {
  id: string;
  publish_count: number;
  total_views: number;
  total_likes: number;
  total_interactions: number;
  last_date: string | null;
}

async function queryAiComicAccount(
  accountId: string,
  from: string,
  to: string,
): Promise<AiComicPlatformAgg> {
  if (accountId.startsWith("zhaohua_official:")) {
    const accountKey = accountId.slice("zhaohua_official:".length);
    const rows = (await db.execute(sql`
      WITH latest AS (
        SELECT DISTINCT ON (item_id)
          item_id,
          (publish_time AT TIME ZONE 'Asia/Shanghai')::date AS pub_date,
          COALESCE(view_count, 0) AS view_count,
          COALESCE(like_count, 0) AS like_count,
          COALESCE(comment_count, 0) AS comment_count,
          COALESCE(share_count, 0) AS share_count
        FROM zhaohua_official_video_snapshot
        WHERE account_key = ${accountKey}
        ORDER BY item_id, snapshot_date DESC
      )
      SELECT
        COUNT(*)::int AS publish_count,
        COALESCE(SUM(view_count), 0)::float AS total_views,
        COALESCE(SUM(like_count), 0)::float AS total_likes,
        COALESCE(SUM(like_count + comment_count + share_count), 0)::float AS total_interactions,
        MAX(pub_date)::text AS last_date
      FROM latest
      WHERE pub_date BETWEEN ${from}::date AND ${to}::date
    `)) as unknown as Omit<AiComicPlatformAgg, "id">[];
    const row = rows[0];
    return {
      id: accountId,
      publish_count: Number(row?.publish_count ?? 0),
      total_views: Number(row?.total_views ?? 0),
      total_likes: Number(row?.total_likes ?? 0),
      total_interactions: Number(row?.total_interactions ?? 0),
      last_date: row?.last_date ?? null,
    };
  }
  const platform = AI_COMIC_STATIC_PLATFORMS[accountId];
  if (!platform) {
    return {
      id: accountId,
      publish_count: 0,
      total_views: 0,
      total_likes: 0,
      total_interactions: 0,
      last_date: null,
    };
  }
  const rows = (await db.execute(sql`
    WITH latest AS (
      SELECT DISTINCT ON (item_id)
        item_id,
        (publish_time AT TIME ZONE 'Asia/Shanghai')::date AS pub_date,
        COALESCE(view_count, 0) AS view_count,
        COALESCE(like_count, 0) AS like_count,
        COALESCE(comment_count, 0) AS comment_count,
        COALESCE(share_count, 0) AS share_count
      FROM ${sql.identifier(platform.table)}
      ORDER BY item_id, snapshot_date DESC
    )
    SELECT
      COUNT(*)::int AS publish_count,
      COALESCE(SUM(view_count), 0)::float AS total_views,
      COALESCE(SUM(like_count), 0)::float AS total_likes,
      COALESCE(SUM(like_count + comment_count + share_count), 0)::float AS total_interactions,
      MAX(pub_date)::text AS last_date
    FROM latest
    WHERE pub_date BETWEEN ${from}::date AND ${to}::date
  `)) as unknown as Omit<AiComicPlatformAgg, "id">[];
  const row = rows[0];
  return {
    id: accountId,
    publish_count: Number(row?.publish_count ?? 0),
    total_views: Number(row?.total_views ?? 0),
    total_likes: Number(row?.total_likes ?? 0),
    total_interactions: Number(row?.total_interactions ?? 0),
    last_date: row?.last_date ?? null,
  };
}

export async function aiComicValue(
  binding: GoalBinding,
  ids: string[],
  from: string,
  to: string,
  accounts: GoalAccountOption[],
): Promise<SourceValue> {
  if (!ids.length) return { actual: null, as_of: null, note: "所选范围暂无漫剧/官号平台" };
  const aggs = await Promise.all(ids.map((id) => queryAiComicAccount(id, from, to)));
  const byId = new Map(aggs.map((a) => [a.id, a]));
  const totalPublish = aggs.reduce((sum, a) => sum + a.publish_count, 0);
  const totalViews = aggs.reduce((sum, a) => sum + a.total_views, 0);
  const totalLikes = aggs.reduce((sum, a) => sum + a.total_likes, 0);
  const totalInteractions = aggs.reduce((sum, a) => sum + a.total_interactions, 0);
  const lastDate = aggs.reduce<string | null>(
    (max, a) => (a.last_date && (!max || a.last_date > max) ? a.last_date : max),
    null,
  );

  const pickValue = (agg: AiComicPlatformAgg): number | null => {
    if (binding.field === "publish_count") return agg.publish_count;
    if (binding.field === "total_views") return agg.total_views;
    if (binding.field === "total_likes") return agg.total_likes;
    if (binding.field === "total_interactions") return agg.total_interactions;
    return agg.publish_count > 0 ? Number((agg.total_views / agg.publish_count).toFixed(1)) : null;
  };

  const account_values: GoalAccountValue[] = accounts.map((account) => {
    const agg = byId.get(account.id);
    const val = agg ? pickValue(agg) : null;
    return {
      id: account.id,
      name: account.name,
      actual: val,
      as_of: agg?.last_date ?? null,
      status:
        agg && agg.publish_count > 0
          ? "ready"
          : binding.field === "avg_views"
            ? "pending"
            : "no_record",
      note:
        agg && agg.publish_count > 0
          ? `发布 ${agg.publish_count} 条 · 播放 ${Math.round(agg.total_views)}`
          : "本期无发布作品",
    };
  });

  if (binding.field === "avg_views") {
    if (!totalPublish) {
      return {
        actual: null,
        as_of: null,
        note: "本期暂无发布作品，无法计算篇均播放",
        account_values,
        account_values_additive: false,
      };
    }
    const avg = Number((totalViews / totalPublish).toFixed(1));
    return {
      actual: avg,
      as_of: lastDate ?? to,
      note: `总播放 ${Math.round(totalViews)} ÷ 发布 ${totalPublish} 条 = 篇均 ${avg}`,
      account_values,
      account_values_additive: false,
    };
  }

  const totalActual =
    binding.field === "publish_count"
      ? totalPublish
      : binding.field === "total_views"
        ? totalViews
        : binding.field === "total_likes"
          ? totalLikes
          : totalInteractions;

  return {
    actual: totalActual,
    as_of: lastDate ?? to,
    note: `共统计 ${ids.length} 个平台/官号 · 本期发布 ${totalPublish} 条`,
    account_values,
    account_values_additive: true,
  };
}

// ─── 3. 商务 / 招聘中心（recruitment）───────────────────────────────────────

export async function recruitmentAccountsForScope(
  scope: ExtendedSourceScope,
  product: string,
  departmentId: string | null,
): Promise<GoalAccountOption[]> {
  const recruiterQuery =
    product === "hr_recruitment"
      ? sql`
          SELECT DISTINCT recruiter_user_id AS user_id
          FROM recruitment_application
          WHERE recruiter_user_id IS NOT NULL
        `
      : sql`
          SELECT DISTINCT recruiter_user_id AS user_id
          FROM business_recruitment_candidate
          WHERE recruiter_user_id IS NOT NULL
        `;
  const rows = await db.execute(sql`
    WITH recruiters AS (
      ${recruiterQuery}
      UNION
      SELECT du.user_id
      FROM dingtalk_user du
      JOIN dingtalk_dept d ON du.dept_ids ? d.dept_id
      WHERE du.active = true AND (d.name LIKE '%商务%' OR d.name LIKE '%招聘%' OR d.name LIKE '%人事%')
    )
    SELECT du.user_id AS id, du.name,
      jsonb_build_array(du.user_id) AS operator_ids
    FROM recruiters r
    JOIN dingtalk_user du ON du.user_id = r.user_id
    WHERE du.active = true
      AND ${scope.full ? sql`true` : oneOf(sql`du.user_id`, scope.userIds)}
      AND ${departmentId ? sql`du.dept_ids ? ${departmentId}` : sql`true`}
    ORDER BY du.name, du.user_id
  `);
  return rows as unknown as GoalAccountOption[];
}

export async function recruitmentValue(
  binding: GoalBinding,
  ids: string[],
  from: string,
  to: string,
  accounts: GoalAccountOption[],
): Promise<SourceValue> {
  if (!ids.length) return { actual: null, as_of: null, note: "所选范围暂无商务/招聘负责人" };

  const rows =
    binding.product === "hr_recruitment"
      ? ((await db.execute(sql`
          SELECT
            recruiter_user_id AS user_id,
            COUNT(*) FILTER (
              WHERE stage IN ('joined', 'trial_pass')
                AND COALESCE(actual_join_date, expected_join_date) BETWEEN ${from}::date AND ${to}::date
            )::int AS signed_count,
            COUNT(*) FILTER (
              WHERE stage = 'trial_pass'
                AND COALESCE(trial_date, actual_join_date) BETWEEN ${from}::date AND ${to}::date
            )::int AS live_count,
            COUNT(*) FILTER (
              WHERE stage IN ('joined', 'trial_pass')
                AND COALESCE(actual_join_date, expected_join_date) BETWEEN ${from}::date AND ${to}::date
                AND stage = 'trial_pass'
            )::int AS signed_and_live_count,
            COUNT(*) FILTER (
              WHERE invited_date BETWEEN ${from}::date AND ${to}::date
            )::int AS candidate_count,
            MAX(COALESCE(trial_date, actual_join_date, invited_date))::text AS last_date
          FROM recruitment_application
          WHERE ${oneOf(sql`recruiter_user_id`, ids)}
          GROUP BY recruiter_user_id
        `)) as unknown as {
          user_id: string;
          signed_count: number;
          live_count: number;
          signed_and_live_count: number;
          candidate_count: number;
          last_date: string | null;
        }[])
      : ((await db.execute(sql`
          SELECT
            recruiter_user_id AS user_id,
            COUNT(*) FILTER (
              WHERE (signing_status = 'signed' OR status IN ('signed', 'live'))
                AND COALESCE(join_date, (updated_at AT TIME ZONE 'Asia/Shanghai')::date) BETWEEN ${from}::date AND ${to}::date
            )::int AS signed_count,
            COUNT(*) FILTER (
              WHERE status = 'live'
                AND COALESCE(first_live_date, join_date, (updated_at AT TIME ZONE 'Asia/Shanghai')::date) BETWEEN ${from}::date AND ${to}::date
            )::int AS live_count,
            COUNT(*) FILTER (
              WHERE (signing_status = 'signed' OR status IN ('signed', 'live'))
                AND COALESCE(join_date, (updated_at AT TIME ZONE 'Asia/Shanghai')::date) BETWEEN ${from}::date AND ${to}::date
                AND (status = 'live' OR first_live_date IS NOT NULL)
            )::int AS signed_and_live_count,
            COUNT(*) FILTER (
              WHERE (created_at AT TIME ZONE 'Asia/Shanghai')::date BETWEEN ${from}::date AND ${to}::date
            )::int AS candidate_count,
            MAX(COALESCE(first_live_date, join_date, (created_at AT TIME ZONE 'Asia/Shanghai')::date))::text AS last_date
          FROM business_recruitment_candidate
          WHERE ${oneOf(sql`recruiter_user_id`, ids)}
          GROUP BY recruiter_user_id
        `)) as unknown as {
          user_id: string;
          signed_count: number;
          live_count: number;
          signed_and_live_count: number;
          candidate_count: number;
          last_date: string | null;
        }[]);

  const byUser = new Map(rows.map((r) => [r.user_id, r]));
  const totalSigned = rows.reduce((sum, r) => sum + Number(r.signed_count ?? 0), 0);
  const totalLive = rows.reduce((sum, r) => sum + Number(r.live_count ?? 0), 0);
  const totalSignedAndLive = rows.reduce((sum, r) => sum + Number(r.signed_and_live_count ?? 0), 0);
  const totalCandidates = rows.reduce((sum, r) => sum + Number(r.candidate_count ?? 0), 0);
  const lastDate = rows.reduce<string | null>(
    (max, r) => (r.last_date && (!max || r.last_date > max) ? r.last_date : max),
    null,
  );

  if (binding.field === "live_rate") {
    const account_values: GoalAccountValue[] = accounts.map((a) => {
      const r = byUser.get(a.id);
      const s = Number(r?.signed_count ?? 0);
      const sl = Number(r?.signed_and_live_count ?? 0);
      return {
        id: a.id,
        name: a.name,
        actual: s > 0 ? Number(((sl / s) * 100).toFixed(2)) : null,
        as_of: r?.last_date ?? null,
        status: s > 0 ? "ready" : "pending",
        note: s > 0 ? `${sl}/${s} 人` : "本期暂无签约/入职记录",
      };
    });
    if (!totalSigned) {
      return {
        actual: null,
        as_of: null,
        note: "本期暂无签约/入职记录，无法计算转化率",
        account_values,
        account_values_additive: false,
      };
    }
    const rate = Number(((totalSignedAndLive / totalSigned) * 100).toFixed(2));
    return {
      actual: rate,
      as_of: lastDate ?? to,
      note: `${totalSignedAndLive} 人达标 ÷ ${totalSigned} 人签约/入职 = ${rate}%`,
      account_values,
      account_values_additive: false,
    };
  }

  const fieldKey =
    binding.field === "signed_count"
      ? "signed_count"
      : binding.field === "live_count"
        ? "live_count"
        : "candidate_count";
  const total =
    fieldKey === "signed_count"
      ? totalSigned
      : fieldKey === "live_count"
        ? totalLive
        : totalCandidates;

  const account_values: GoalAccountValue[] = accounts.map((a) => {
    const r = byUser.get(a.id);
    const val = Number(r?.[fieldKey] ?? 0);
    return {
      id: a.id,
      name: a.name,
      actual: val,
      as_of: r?.last_date ?? null,
      status: r ? "ready" : "no_record",
      note: r ? `${val}人` : "本期无记录，按0计入",
    };
  });

  return {
    actual: total,
    as_of: lastDate ?? to,
    note: `共 ${total} 人（签约/入职 ${totalSigned} · 开播/试播 ${totalLive} · 建档/邀约 ${totalCandidates}）`,
    account_values,
    account_values_additive: true,
  };
}
