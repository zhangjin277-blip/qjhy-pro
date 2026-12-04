import { ALL_COLUMNS, ALL_GROUPS } from "@/modules/anchors";
import { BUYU_REPORT_COLUMNS, BUYU_PERCENT_COLUMNS, BUYU_MONEY_COLUMNS } from "@/modules/buyu";
import { DOUYIN_METRIC_META } from "./douyin-meta";
import type { GoalSource } from "./types";

export const GOAL_SOURCES: readonly GoalSource[] = [
  "douyin",
  "buyu",
  "editing",
  "ai_comic",
  "recruitment",
] as const;

export const GOAL_SOURCE_LABELS: Record<GoalSource, string> = {
  douyin: "抖音 · 主播明细",
  buyu: "捕鱼 · 投流日志",
  editing: "剪辑 · 剪辑工作台",
  ai_comic: "AIGC · 漫剧与官号视频",
  recruitment: "商务 / 招聘中心",
};

export interface GoalMetricOption {
  key: string;
  label: string;
  group: string;
  subGroup?: string;
  unit: string;
  kind: "sum" | "count" | "ratio";
  selectable: boolean;
  note: string;
  direction: "gte" | "lte";
}
const computed = new Set([
  "controller_total_amount",
  "minigame_total_amount",
  "g_total_amount",
  "g_promote_active_amount",
  "v_total_amount",
  "v_promote_active_amount",
]);
export const DOUYIN_GOAL_GROUPS = [...ALL_GROUPS];
export const DOUYIN_GOAL_METRICS: GoalMetricOption[] = ALL_COLUMNS.filter((c) => !c.pinned).map(
  (c) => {
    const numeric = ["number", "duration", "percent"].includes(c.fmt);
    const query = DOUYIN_METRIC_META[c.key];
    const money = /流水|收入|分账|分成收入|付费金额|分成\(分成后\)|道具分成|充值流水/.test(c.label);
    const unit =
      c.fmt === "percent"
        ? "%"
        : c.fmt === "duration"
          ? "小时"
          : /\(s\)$/.test(c.label)
            ? "秒"
            : /音浪/.test(c.label)
              ? "音浪"
              : money
                ? "元"
                : /天/.test(c.label)
                  ? "天"
                  : /人数|用户|玩家|UV|ACU|PCU|粉丝|关注|涨粉|人气|feed_acu/.test(c.label)
                    ? "人"
                    : /时长/.test(c.label)
                      ? "小时"
                      : /分$/.test(c.label)
                        ? "分"
                        : "次";
    const known = !!query || computed.has(c.key);
    return {
      key: c.key,
      label: c.label,
      group: c.group,
      subGroup: c.subGroup,
      unit,
      kind:
        c.fmt === "percent"
          ? "ratio"
          : query?.additive && (unit === "人" || unit === "次" || unit === "天")
            ? "count"
            : "sum",
      selectable: numeric && known,
      direction: "gte",
      note: !numeric
        ? "信息字段，不适合作为数值目标"
        : !known
          ? "该字段暂未配置目标统计口径"
          : query && !query.additive
            ? "同主播明细的单主播口径；请选择一个主播，避免跨主播平均比率或峰值"
            : /UV|人数|用户|玩家/.test(c.label)
              ? "同主播明细按日累计口径；不代表整周期去重人数"
              : "同主播明细字段，按选定周期及账号范围统计",
    };
  },
);
export const BUYU_GOAL_GROUPS = ["投流规模", "付费与成本", "ROI", "留存", "自然量", "账号达标"];
export const BUYU_GOAL_METRICS: GoalMetricOption[] = BUYU_REPORT_COLUMNS.map((label) => ({
  key: label,
  label,
  group: label.includes("自然量")
    ? "自然量"
    : label.includes("ROI")
      ? "ROI"
      : label.includes("留")
        ? "留存"
        : label.includes("付费") || label === "总CPI"
          ? "付费与成本"
          : "投流规模",
  unit: BUYU_PERCENT_COLUMNS.has(label) ? "%" : BUYU_MONEY_COLUMNS.has(label) ? "元" : "人",
  kind: BUYU_PERCENT_COLUMNS.has(label) ? "ratio" : BUYU_MONEY_COLUMNS.has(label) ? "sum" : "count",
  selectable: true,
  direction: label === "总CPI" || label === "首日付费成本" ? "lte" : "gte",
  note: "来自捕鱼直播·投流日志；优先使用匹配月份的报表汇总，跨月比率不直接相加或平均",
}));
BUYU_GOAL_METRICS.push({
  key: "qualified_accounts",
  label: "达标账号数",
  group: "账号达标",
  unit: "个",
  kind: "count",
  selectable: true,
  direction: "gte",
  note: "按选定产品的月汇总实时净ROI及最低消耗判断；账号去重，不含外部账号，未知ROI单列",
});
export const EDITING_GOAL_GROUPS = ["剪辑产出", "效率与质量"];
export const EDITING_GOAL_METRICS: GoalMetricOption[] = [
  {
    key: "edited_count",
    label: "有效发片数",
    group: "剪辑产出",
    unit: "条",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "来自剪辑工作台；按交片日（edited_uploaded_at）统计，排除已删除与不合格任务",
  },
  {
    key: "edited_daily_avg",
    label: "工作日日均发片",
    group: "效率与质量",
    unit: "条/天",
    kind: "sum",
    selectable: true,
    direction: "gte",
    note: "当期有效发片数 ÷ 考勤出勤天数（无考勤记录时按交片活跃天数折算）",
  },
  {
    key: "published_count",
    label: "已发布成片数",
    group: "剪辑产出",
    unit: "条",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "来自剪辑工作台；按发布日统计状态为已发布且未不合格的成片条数",
  },
  {
    key: "disqualified_rate",
    label: "不合格率",
    group: "效率与质量",
    unit: "%",
    kind: "ratio",
    selectable: true,
    direction: "lte",
    note: "当期标记不合格的任务数 ÷ 当期总交片数 × 100%",
  },
];

export const AI_COMIC_GOAL_GROUPS = ["内容产出", "播放与互动"];
export const AI_COMIC_GOAL_METRICS: GoalMetricOption[] = [
  {
    key: "publish_count",
    label: "发布条数",
    group: "内容产出",
    unit: "条",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "来自多平台漫剧及造化官号视频快照；按作品发布时间统计当期去重作品数",
  },
  {
    key: "total_views",
    label: "总播放量",
    group: "播放与互动",
    unit: "次",
    kind: "sum",
    selectable: true,
    direction: "gte",
    note: "当期发布作品的最新快照播放量累计",
  },
  {
    key: "avg_views",
    label: "篇均播放量",
    group: "播放与互动",
    unit: "次",
    kind: "sum",
    selectable: true,
    direction: "gte",
    note: "当期发布作品的总播放量 ÷ 发布条数",
  },
  {
    key: "total_likes",
    label: "总点赞量",
    group: "播放与互动",
    unit: "次",
    kind: "sum",
    selectable: true,
    direction: "gte",
    note: "当期发布作品的最新快照点赞量累计",
  },
  {
    key: "total_interactions",
    label: "总互动量",
    group: "播放与互动",
    unit: "次",
    kind: "sum",
    selectable: true,
    direction: "gte",
    note: "当期发布作品的点赞 + 评论 + 转发累计",
  },
];

export const RECRUITMENT_GOAL_GROUPS = ["招募结果", "过程与转化"];
export const RECRUITMENT_GOAL_METRICS: GoalMetricOption[] = [
  {
    key: "signed_count",
    label: "签约 / 入职人数",
    group: "招募结果",
    unit: "人",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "商务招募按签约入职日期统计已签约/已开播主播；招聘中心按实际入职日期统计已入职/试播通过人数",
  },
  {
    key: "live_count",
    label: "开播 / 试播通过人数",
    group: "招募结果",
    unit: "人",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "商务招募按首播日期统计已开播主播；招聘中心按试播日期统计试播通过人数",
  },
  {
    key: "live_rate",
    label: "入会开播率 / 试播通过率",
    group: "过程与转化",
    unit: "%",
    kind: "ratio",
    selectable: true,
    direction: "gte",
    note: "当期签约/入职人员中已开播（或试播通过）的占比",
  },
  {
    key: "candidate_count",
    label: "新增建档 / 邀约人数",
    group: "过程与转化",
    unit: "人",
    kind: "count",
    selectable: true,
    direction: "gte",
    note: "商务招募按建档时间统计新增候选人；招聘中心按邀约日期统计邀约人数",
  },
];

export function goalGroups(source: GoalSource): string[] {
  if (source === "douyin") return DOUYIN_GOAL_GROUPS;
  if (source === "buyu") return BUYU_GOAL_GROUPS;
  if (source === "editing") return EDITING_GOAL_GROUPS;
  if (source === "ai_comic") return AI_COMIC_GOAL_GROUPS;
  return RECRUITMENT_GOAL_GROUPS;
}

export function goalMetrics(source: GoalSource) {
  if (source === "douyin") return DOUYIN_GOAL_METRICS;
  if (source === "buyu") return BUYU_GOAL_METRICS;
  if (source === "editing") return EDITING_GOAL_METRICS;
  if (source === "ai_comic") return AI_COMIC_GOAL_METRICS;
  return RECRUITMENT_GOAL_METRICS;
}
export function metricOption(source: GoalSource, key: string) {
  return goalMetrics(source).find((m) => m.key === key);
}
/** Virtual goal scope only; stored crawler dataset IDs remain unchanged. */
export const BUYU_TOTAL_PRODUCT = "product_buyu_all";
export const BUYU_SOURCE_PRODUCTS = [
  { id: "product_buyu", name: "3D" },
  { id: "product_ue4", name: "UE4" },
  { id: "product_urp", name: "URP" },
] as const;
export function buyuProductIds(product: string): string[] {
  return product === BUYU_TOTAL_PRODUCT
    ? BUYU_SOURCE_PRODUCTS.map((p) => p.id)
    : BUYU_SOURCE_PRODUCTS.some((p) => p.id === product)
      ? [product]
      : [];
}
export const SOURCE_PRODUCTS: Record<GoalSource, readonly { id: string; name: string }[]> = {
  douyin: [
    { id: "ddz", name: "斗地主" },
    { id: "three", name: "三冰" },
    { id: "zhaohua", name: "造化" },
  ],
  buyu: [{ id: BUYU_TOTAL_PRODUCT, name: "总盘（3D / UE4 / URP）" }, ...BUYU_SOURCE_PRODUCTS],
  editing: [
    { id: "editing_all", name: "全部剪辑" },
    { id: "editing_buyu", name: "捕鱼系" },
    { id: "editing_ddz", name: "斗地主" },
    { id: "editing_other", name: "其他产品" },
  ],
  ai_comic: [
    { id: "ai_comic_all", name: "全平台汇总" },
    { id: "bilibili", name: "B站漫剧" },
    { id: "kuaishou", name: "快手漫剧" },
    { id: "wechat", name: "视频号漫剧" },
    { id: "xiaohongshu", name: "小红书漫剧" },
    { id: "zhaohua_official", name: "造化官号（抖音）" },
  ],
  recruitment: [
    { id: "business_anchor", name: "商务主播招募" },
    { id: "hr_recruitment", name: "招聘中心（入职/试播）" },
  ],
};

/** Monthly allocation is meaningful only for additive measures. */
export function isAdditiveMetric(source: GoalSource, field: string): boolean {
  if (source === "douyin")
    return DOUYIN_METRIC_META[field]?.additive === true || computed.has(field);
  if (source === "buyu") return ["消耗", "新增", "自然量新增"].includes(field);
  if (source === "editing") return ["edited_count", "published_count"].includes(field);
  if (source === "ai_comic")
    return ["publish_count", "total_views", "total_likes", "total_interactions"].includes(field);
  return ["signed_count", "live_count", "candidate_count"].includes(field);
}
