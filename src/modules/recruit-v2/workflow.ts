import type {
  RecruitV2ExamStatus,
  RecruitV2GameAccountStatus,
  RecruitV2GuildStatus,
  RecruitV2Platform,
  RecruitV2Review14dStatus,
  RecruitV2Review7dStatus,
  RecruitV2Status,
  RecruitV2VideoReviewStatus,
} from "./types";

export const RECRUIT_V2_STATUS_LABEL: Record<RecruitV2Status, string> = {
  pending_trial_video: "待传试播",
  pending_video_review: "待审试播",
  pending_guild_join: "待入会确认",
  open_for_claim: "待领用分配",
  in_training: "培训考试中",
  pending_game_account: "游戏账号(24h)",
  pending_first_live: "待正式开播",
  live_reviewing: "开播复评中",
  graduated: "已通过转正",
  rejected: "已淘汰",
  dropped: "已流失",
};

export const RECRUIT_V2_STATUS_ORDER: RecruitV2Status[] = [
  "pending_trial_video",
  "pending_video_review",
  "pending_guild_join",
  "open_for_claim",
  "in_training",
  "pending_game_account",
  "pending_first_live",
  "live_reviewing",
  "graduated",
  "rejected",
  "dropped",
];

export const RECRUIT_V2_PLATFORM_LABEL: Record<RecruitV2Platform, string> = {
  douyin: "抖音",
  kuaishou: "快手",
  other: "其他",
};

export const RECRUIT_V2_VIDEO_REVIEW_LABEL: Record<RecruitV2VideoReviewStatus, string> = {
  pending: "待审核",
  approved: "已通过",
  revision_needed: "退回重录",
  rejected: "未通过",
};

export const RECRUIT_V2_GUILD_STATUS_LABEL: Record<RecruitV2GuildStatus, string> = {
  not_sent: "待商务填入会信息",
  sent: "商务已填，待拉公会",
  joined: "负责人已确认入会",
};

export const RECRUIT_V2_EXAM_STATUS_LABEL: Record<RecruitV2ExamStatus, string> = {
  pending: "待考试",
  passed: "已通过",
  failed: "未通过(待补考)",
};

export const RECRUIT_V2_GAME_ACCOUNT_LABEL: Record<RecruitV2GameAccountStatus, string> = {
  not_requested: "待运营申请",
  requested: "已申请待发放",
  issued: "已发放",
};

export const RECRUIT_V2_REVIEW_7D_LABEL: Record<RecruitV2Review7dStatus, string> = {
  pending: "待复评",
  passed: "通过",
  needs_coaching: "重点辅导",
  eliminated: "淘汰",
};

export const RECRUIT_V2_REVIEW_14D_LABEL: Record<RecruitV2Review14dStatus, string> = {
  pending: "待复评",
  passed: "正式通过",
  extended: "延长观察",
  eliminated: "淘汰",
};

/** YYYY-MM-DD + days（纯日期加减，不受本地时区偏移影响） */
export function addDaysToDateString(dateStr: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** 当前上海日期 YYYY-MM-DD */
export function todayShanghaiDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 两个 YYYY-MM-DD 相差天数（target - base） */
export function diffDays(baseDate: string, targetDate: string): number {
  const [by = 1970, bm = 1, bd = 1] = baseDate.split("-").map(Number);
  const [ty = 1970, tm = 1, td = 1] = targetDate.split("-").map(Number);
  const a = Date.UTC(by, bm - 1, bd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

export interface GameAccountSlaState {
  level: "none" | "pending_request" | "normal" | "warning" | "overdue" | "completed";
  label: string;
  overdueHours: number;
  remainingHours: number;
}

export function computeGameAccountSla(
  status: RecruitV2GameAccountStatus,
  deadlineAt: string | null,
  issuedAt: string | null,
  nowMs: number = Date.now(),
): GameAccountSlaState {
  if (status === "issued") {
    if (deadlineAt && issuedAt && new Date(issuedAt).getTime() > new Date(deadlineAt).getTime()) {
      const overH = Math.max(
        1,
        Math.ceil((new Date(issuedAt).getTime() - new Date(deadlineAt).getTime()) / 3_600_000),
      );
      return {
        level: "completed",
        label: `已发放（超时${overH}h）`,
        overdueHours: overH,
        remainingHours: 0,
      };
    }
    return { level: "completed", label: "24h内已发放", overdueHours: 0, remainingHours: 0 };
  }
  if (status === "not_requested") {
    return {
      level: "pending_request",
      label: "待运营提交申请",
      overdueHours: 0,
      remainingHours: 24,
    };
  }
  if (!deadlineAt) {
    return { level: "normal", label: "待发放", overdueHours: 0, remainingHours: 24 };
  }
  const diffMs = new Date(deadlineAt).getTime() - nowMs;
  if (diffMs < 0) {
    const overdueHours = Math.max(1, Math.ceil(Math.abs(diffMs) / 3_600_000));
    return {
      level: "overdue",
      label: `已超时 ${overdueHours}h`,
      overdueHours,
      remainingHours: 0,
    };
  }
  const remainingHours = Math.max(1, Math.ceil(diffMs / 3_600_000));
  if (remainingHours <= 4) {
    return {
      level: "warning",
      label: `剩余 ${remainingHours}h`,
      overdueHours: 0,
      remainingHours,
    };
  }
  return {
    level: "normal",
    label: `剩余 ${remainingHours}h`,
    overdueHours: 0,
    remainingHours,
  };
}

export interface ReviewDueState {
  level: "none" | "upcoming" | "due_soon" | "overdue" | "completed";
  label: string;
  daysUntilDue: number | null;
}

export function computeReviewDueState(
  dueDate: string | null,
  reviewStatus: string,
  dayLabel: "7天" | "14天",
  today: string = todayShanghaiDate(),
): ReviewDueState {
  if (!dueDate) {
    return { level: "none", label: "未开播", daysUntilDue: null };
  }
  if (reviewStatus !== "pending") {
    return { level: "completed", label: `${dayLabel}已评`, daysUntilDue: 0 };
  }
  const delta = diffDays(today, dueDate);
  if (delta < 0) {
    return {
      level: "overdue",
      label: `${dayLabel}逾期 ${Math.abs(delta)}天`,
      daysUntilDue: delta,
    };
  }
  if (delta === 0) {
    return { level: "due_soon", label: `今日${dayLabel}复评`, daysUntilDue: 0 };
  }
  if (delta <= 1) {
    return { level: "due_soon", label: `明日${dayLabel}复评`, daysUntilDue: delta };
  }
  return { level: "upcoming", label: `距${dayLabel} ${delta}天`, daysUntilDue: delta };
}

export function isCandidateActive(status: RecruitV2Status): boolean {
  return status !== "graduated" && status !== "rejected" && status !== "dropped";
}
