"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  ChevronRight,
  Clock,
  Gamepad2,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from "lucide-react";

import {
  computeGameAccountSla,
  computeReviewDueState,
  getRecruitV2BoardAction,
  isCandidateActive,
  RECRUIT_V2_EXAM_STATUS_LABEL,
  RECRUIT_V2_GUILD_STATUS_LABEL,
  RECRUIT_V2_PLATFORM_LABEL,
  RECRUIT_V2_STATUS_LABEL,
  RECRUIT_V2_STATUS_ORDER,
  RECRUIT_V2_VIDEO_REVIEW_LABEL,
  type RecruitV2BoardData,
  type RecruitV2ListRow,
  type RecruitV2Platform,
  type RecruitV2Status,
  type RecruitV2TrainingCourseView,
} from "@/modules/recruit-v2";

import { CandidateCreateModal } from "./candidate-create-modal";
import { CandidateDetailDrawer } from "./candidate-detail-drawer";
import { CourseManagerModal } from "./course-manager-modal";

interface Props {
  initialBoard: RecruitV2BoardData;
  products: string[];
}

const KANBAN_STAGES: {
  status: RecruitV2Status;
  accent: string;
  dot: string;
  bg: string;
}[] = [
  {
    status: "pending_trial_video",
    accent: "text-slate-700",
    dot: "bg-slate-400",
    bg: "bg-slate-50/90",
  },
  {
    status: "pending_video_review",
    accent: "text-indigo-700",
    dot: "bg-indigo-500",
    bg: "bg-indigo-50/40",
  },
  {
    status: "pending_guild_join",
    accent: "text-teal-700",
    dot: "bg-teal-500",
    bg: "bg-teal-50/40",
  },
  {
    status: "open_for_claim",
    accent: "text-amber-800",
    dot: "bg-amber-500",
    bg: "bg-amber-50/40",
  },
  {
    status: "in_training",
    accent: "text-sky-700",
    dot: "bg-sky-500",
    bg: "bg-sky-50/40",
  },
  {
    status: "pending_game_account",
    accent: "text-orange-700",
    dot: "bg-orange-500",
    bg: "bg-orange-50/40",
  },
  {
    status: "pending_first_live",
    accent: "text-cyan-700",
    dot: "bg-cyan-500",
    bg: "bg-cyan-50/40",
  },
  {
    status: "live_reviewing",
    accent: "text-violet-700",
    dot: "bg-violet-500",
    bg: "bg-violet-50/40",
  },
];

const AVATAR_TONES = [
  "bg-blue-100 text-blue-700",
  "bg-indigo-100 text-indigo-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
  "bg-violet-100 text-violet-700",
];

function avatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 997;
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? "bg-blue-100 text-blue-700";
}

function statusBadgeStyle(status: RecruitV2Status): { pill: string; dot: string } {
  switch (status) {
    case "pending_trial_video":
      return { pill: "bg-slate-100 text-slate-700 ring-slate-200/80", dot: "bg-slate-400" };
    case "pending_video_review":
      return { pill: "bg-indigo-50 text-indigo-700 ring-indigo-200/70", dot: "bg-indigo-500" };
    case "pending_guild_join":
      return { pill: "bg-teal-50 text-teal-700 ring-teal-200/80", dot: "bg-teal-500" };
    case "open_for_claim":
      return { pill: "bg-amber-50 text-amber-800 ring-amber-200/80", dot: "bg-amber-500" };
    case "in_training":
      return { pill: "bg-sky-50 text-sky-700 ring-sky-200/80", dot: "bg-sky-500" };
    case "pending_game_account":
      return { pill: "bg-orange-50 text-orange-700 ring-orange-200/80", dot: "bg-orange-500" };
    case "pending_first_live":
      return { pill: "bg-cyan-50 text-cyan-700 ring-cyan-200/80", dot: "bg-cyan-500" };
    case "live_reviewing":
      return { pill: "bg-violet-50 text-violet-700 ring-violet-200/80", dot: "bg-violet-500" };
    case "graduated":
      return { pill: "bg-emerald-50 text-emerald-700 ring-emerald-200/80", dot: "bg-emerald-500" };
    case "rejected":
      return { pill: "bg-red-50 text-red-700 ring-red-200/80", dot: "bg-red-500" };
    case "dropped":
      return { pill: "bg-slate-100 text-slate-500 ring-slate-200/80", dot: "bg-slate-400" };
  }
}

function platformTagClass(platform: RecruitV2Platform): string {
  if (platform === "douyin") return "bg-slate-900 text-white";
  if (platform === "kuaishou") return "bg-orange-500 text-white";
  return "bg-slate-200 text-slate-700";
}

function rowHasAlert(row: RecruitV2ListRow): boolean {
  if (row.status === "pending_game_account") {
    const sla = computeGameAccountSla(
      row.gameAccountStatus,
      row.gameAccountDeadlineAt,
      row.gameAccountIssuedAt,
    );
    if (sla.level === "overdue" || sla.level === "warning") return true;
  }
  if (row.status === "live_reviewing") {
    const d7 = computeReviewDueState(row.review7dDueDate, row.review7dStatus, "7天");
    const d14 = computeReviewDueState(row.review14dDueDate, row.review14dStatus, "14天");
    if (
      d7.level === "overdue" ||
      d7.level === "due_soon" ||
      d14.level === "overdue" ||
      d14.level === "due_soon"
    ) {
      return true;
    }
  }
  return false;
}

export function RecruitV2Client({ initialBoard, products }: Props) {
  const [board, setBoard] = useState<RecruitV2BoardData>(initialBoard);
  const [refreshing, setRefreshing] = useState(false);

  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [statusFilter, setStatusFilter] = useState<RecruitV2Status | "all" | "active" | "alerts">(
    "all",
  );
  const [platformFilter, setPlatformFilter] = useState<RecruitV2Platform | "all">("all");
  const [query, setQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [courseOpen, setCourseOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function refreshBoard() {
    setRefreshing(true);
    try {
      const next = await getRecruitV2BoardAction({});
      setBoard(next);
    } finally {
      setRefreshing(false);
    }
  }

  const stats = useMemo(() => {
    const byStatus: Record<RecruitV2Status, number> = {
      pending_trial_video: 0,
      pending_video_review: 0,
      pending_guild_join: 0,
      open_for_claim: 0,
      in_training: 0,
      pending_game_account: 0,
      pending_first_live: 0,
      live_reviewing: 0,
      graduated: 0,
      rejected: 0,
      dropped: 0,
    };
    let alerts = 0;
    let activeCount = 0;
    let gameAccountOverdue = 0;
    let reviewDueCount = 0;
    for (const row of board.rows) {
      byStatus[row.status] += 1;
      if (isCandidateActive(row.status)) activeCount += 1;
      if (rowHasAlert(row)) alerts += 1;
      if (row.status === "pending_game_account") {
        const sla = computeGameAccountSla(
          row.gameAccountStatus,
          row.gameAccountDeadlineAt,
          row.gameAccountIssuedAt,
        );
        if (sla.level === "overdue") gameAccountOverdue += 1;
      }
      if (row.status === "live_reviewing") {
        const d7 = computeReviewDueState(row.review7dDueDate, row.review7dStatus, "7天");
        const d14 = computeReviewDueState(row.review14dDueDate, row.review14dStatus, "14天");
        if (
          d7.level === "overdue" ||
          d7.level === "due_soon" ||
          d14.level === "overdue" ||
          d14.level === "due_soon"
        ) {
          reviewDueCount += 1;
        }
      }
    }
    return {
      all: board.rows.length,
      activeCount,
      alerts,
      gameAccountOverdue,
      reviewDueCount,
      byStatus,
    };
  }, [board.rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return board.rows.filter((row) => {
      if (statusFilter === "alerts") {
        if (!rowHasAlert(row)) return false;
      } else if (statusFilter === "active") {
        if (!isCandidateActive(row.status)) return false;
      } else if (statusFilter !== "all" && row.status !== statusFilter) {
        return false;
      }
      if (platformFilter !== "all" && row.platform !== platformFilter) return false;
      if (q) {
        const hay = [
          row.anchorName,
          row.wechatId,
          row.phone,
          row.recruiterName,
          row.operatorName ?? "",
          row.gameProduct ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [board.rows, statusFilter, platformFilter, query]);

  return (
    <div className="space-y-4">
      {/* 头部卡片 */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white via-white to-blue-50/70 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-sm shadow-blue-500/25">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-slate-900">
                  商务招募工作台
                </h1>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-600 ring-1 ring-blue-200/70">
                  新版全链路
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                商务建档试播 · 运营审核入会 · 多人竞领分配 · 培训考试勾选 · 24h游戏账号 ·
                7/14天开播复评
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={refreshBoard}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-500 ${refreshing ? "animate-spin" : ""}`}
              />
              刷新
            </button>
            {board.capabilities.canConfigCourse && (
              <button
                type="button"
                onClick={() => setCourseOpen(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
              >
                <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                培训课程库
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {board.courses.filter((c) => c.isActive).length}
                </span>
              </button>
            )}
            {board.capabilities.canCreateCandidate && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-3.5 text-xs font-medium text-white shadow-sm shadow-blue-500/25 transition-all hover:brightness-105 active:scale-[0.99]"
              >
                <Plus className="h-3.5 w-3.5" />
                商务新增主播
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI 概览卡片（5 格，大数字 + 可点击快捷筛选） */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === "active" ? "all" : "active")}
          className={`group rounded-xl border p-3.5 text-left transition-all ${
            statusFilter === "active"
              ? "border-blue-400 bg-blue-50/40 ring-2 ring-blue-100"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>在途推进中</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Users className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {stats.activeCount}
            </span>
            <span className="text-[11px] text-slate-400">总计 {stats.all} 人</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "pending_video_review" ? "all" : "pending_video_review",
            )
          }
          className={`group rounded-xl border p-3.5 text-left transition-all ${
            statusFilter === "pending_video_review"
              ? "border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-100"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>待审试播视频</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Video className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {stats.byStatus.pending_video_review}
            </span>
            <span className="text-[11px] text-slate-400">
              待传 {stats.byStatus.pending_trial_video} · 待入会 {stats.byStatus.pending_guild_join}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "open_for_claim" ? "all" : "open_for_claim")
          }
          className={`group rounded-xl border p-3.5 text-left transition-all ${
            statusFilter === "open_for_claim"
              ? "border-amber-400 bg-amber-50/40 ring-2 ring-amber-100"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>待运营领用分配</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <UserCheck className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {stats.byStatus.open_for_claim}
            </span>
            <span className="text-[11px] text-slate-400">培训中 {stats.byStatus.in_training}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "pending_game_account" ? "all" : "pending_game_account",
            )
          }
          className={`group rounded-xl border p-3.5 text-left transition-all ${
            statusFilter === "pending_game_account"
              ? "border-orange-400 bg-orange-50/40 ring-2 ring-orange-100"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>游戏账号 (24h)</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
              <Gamepad2 className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {stats.byStatus.pending_game_account}
            </span>
            {stats.gameAccountOverdue > 0 ? (
              <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                超时 {stats.gameAccountOverdue}
              </span>
            ) : (
              <span className="text-[11px] text-emerald-600">无超时</span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "live_reviewing" ? "all" : "live_reviewing")
          }
          className={`group col-span-2 rounded-xl border p-3.5 text-left transition-all lg:col-span-1 ${
            statusFilter === "live_reviewing"
              ? "border-violet-400 bg-violet-50/40 ring-2 ring-violet-100"
              : "border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>7/14天复评中</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Award className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              {stats.byStatus.live_reviewing}
            </span>
            {stats.reviewDueCount > 0 ? (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                待评 {stats.reviewDueCount}
              </span>
            ) : (
              <span className="text-[11px] text-emerald-600">
                已转正 {stats.byStatus.graduated}
              </span>
            )}
          </div>
        </button>
      </div>

      {/* 工具栏 + 阶段筛选卡片 */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1 sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索姓名 / 微信号 / 电话 / 商务 / 运营 / 游戏"
                className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50/60 pr-3 pl-8.5 text-xs text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as RecruitV2Platform | "all")}
              className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">全部平台</option>
              <option value="douyin">抖音</option>
              <option value="kuaishou">快手</option>
              <option value="other">其他</option>
            </select>

            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === "alerts" ? "all" : "alerts")}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all ${
                statusFilter === "alerts"
                  ? "bg-red-600 text-white shadow-xs"
                  : stats.alerts > 0
                    ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    : "border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              超时/到期预警
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                  statusFilter === "alerts"
                    ? "bg-white/20 text-white"
                    : stats.alerts > 0
                      ? "bg-red-200/70 text-red-800"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {stats.alerts}
              </span>
            </button>
          </div>

          {/* 表格 / 看板视图切换 */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-all ${
                viewMode === "table"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              列表
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-all ${
                viewMode === "kanban"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              流程看板
            </button>
          </div>
        </div>

        {/* 细分阶段筛选条 */}
        {viewMode === "table" && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                statusFilter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              全部 {stats.all}
            </button>
            {RECRUIT_V2_STATUS_ORDER.map((st) => {
              const active = statusFilter === st;
              const badge = statusBadgeStyle(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-slate-50 text-slate-600 ring-1 ring-slate-200/70 hover:bg-slate-100"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-white" : badge.dot}`} />
                  <span>{RECRUIT_V2_STATUS_LABEL[st]}</span>
                  <span className={`text-[11px] ${active ? "text-blue-100" : "text-slate-400"}`}>
                    {stats.byStatus[st]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* 列表视图 */}
        {viewMode === "table" ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-medium text-slate-500">
                  <th className="px-4 py-2.5">主播信息</th>
                  <th className="px-3 py-2.5">当前阶段</th>
                  <th className="px-3 py-2.5">试播 & 入会</th>
                  <th className="px-3 py-2.5">运营领用 / 归属</th>
                  <th className="px-3 py-2.5">培训 & 考试</th>
                  <th className="px-3 py-2.5">游戏账号 (24h)</th>
                  <th className="px-3 py-2.5">开播 & 7/14天复评</th>
                  <th className="px-3 py-2.5">商务</th>
                  <th className="w-14 px-3 py-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-14 text-center">
                      <div className="mx-auto flex max-w-xs flex-col items-center gap-2 text-slate-400">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100">
                          <Users className="h-5 w-5 text-slate-400" />
                        </div>
                        <p className="text-xs font-medium text-slate-600">暂无符合条件的招募记录</p>
                        <p className="text-[11px]">
                          点击右上角「商务新增主播」建档，或切换上方筛选条件查看
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const badge = statusBadgeStyle(row.status);
                    const sla = computeGameAccountSla(
                      row.gameAccountStatus,
                      row.gameAccountDeadlineAt,
                      row.gameAccountIssuedAt,
                    );
                    const d7 = computeReviewDueState(
                      row.review7dDueDate,
                      row.review7dStatus,
                      "7天",
                    );
                    const d14 = computeReviewDueState(
                      row.review14dDueDate,
                      row.review14dStatus,
                      "14天",
                    );
                    const pct =
                      row.trainingRequiredCount > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (row.trainingCompletedCount / row.trainingRequiredCount) * 100,
                            ),
                          )
                        : 0;

                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedId(row.id)}
                        className="group cursor-pointer transition-colors hover:bg-blue-50/35"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarTone(row.anchorName)}`}
                            >
                              {row.anchorName.slice(0, 1)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-slate-900">
                                  {row.anchorName}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.2 text-[10px] font-medium ${platformTagClass(row.platform)}`}
                                >
                                  {RECRUIT_V2_PLATFORM_LABEL[row.platform]}
                                </span>
                                {row.gameProduct && (
                                  <span className="truncate rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-600">
                                    {row.gameProduct}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-slate-400">
                                微信 {row.wechatId} · {row.phone}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${badge.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                            {RECRUIT_V2_STATUS_LABEL[row.status]}
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <Video className="h-3.5 w-3.5 text-slate-400" />
                            <span className="font-medium">{row.trialVideoCount} 份</span>
                            <span className="text-slate-300">|</span>
                            <span>{RECRUIT_V2_VIDEO_REVIEW_LABEL[row.videoReviewStatus]}</span>
                          </div>
                          {row.videoReviewStatus === "approved" && (
                            <div className="mt-0.5 text-[11px] font-medium text-blue-600">
                              {RECRUIT_V2_GUILD_STATUS_LABEL[row.guildStatus]}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {row.operatorName ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-800">
                              <UserCheck className="h-3 w-3 text-emerald-600" />
                              {row.operatorName}
                            </span>
                          ) : row.status === "open_for_claim" ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                <Users className="h-3.5 w-3.5" />
                                {row.claimApplicationCount} 人竞领
                              </span>
                              {row.myClaimApplied && (
                                <div className="text-[10px] font-medium text-blue-600">
                                  我已提交方案
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          <div className="w-24 space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-600">
                                {row.trainingCompletedCount}/{row.trainingRequiredCount} 课
                              </span>
                              <span
                                className={`font-medium ${
                                  row.examStatus === "passed"
                                    ? "text-emerald-600"
                                    : row.examStatus === "failed"
                                      ? "text-red-600"
                                      : "text-slate-400"
                                }`}
                              >
                                {RECRUIT_V2_EXAM_STATUS_LABEL[row.examStatus]}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  pct === 100 ? "bg-emerald-500" : "bg-blue-500"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3">
                          {row.examStatus !== "passed" &&
                          row.gameAccountStatus === "not_requested" ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                sla.level === "overdue"
                                  ? "bg-red-100 text-red-700 ring-1 ring-red-200"
                                  : sla.level === "warning"
                                    ? "bg-amber-100 text-amber-800 ring-1 ring-amber-200"
                                    : sla.level === "completed"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {sla.label}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {row.firstLiveDate ? (
                            <div className="space-y-1">
                              <div className="text-[11px] text-slate-500">
                                开播 {row.firstLiveDate}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    d7.level === "overdue"
                                      ? "bg-red-100 text-red-700"
                                      : d7.level === "due_soon"
                                        ? "bg-amber-100 text-amber-800"
                                        : d7.level === "completed"
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {d7.label}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                    d14.level === "overdue"
                                      ? "bg-red-100 text-red-700"
                                      : d14.level === "due_soon"
                                        ? "bg-amber-100 text-amber-800"
                                        : d14.level === "completed"
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {d14.label}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300">未开播</span>
                          )}
                        </td>

                        <td className="px-3 py-3 text-slate-600">{row.recruiterName}</td>

                        <td className="px-3 py-3 text-right">
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-blue-600 opacity-75 transition-opacity group-hover:opacity-100">
                            处理
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* 流程看板视图（Kanban） */
          <div className="flex gap-3 overflow-x-auto pb-2">
            {KANBAN_STAGES.map((col) => {
              const items = filteredRows.filter((r) => r.status === col.status);
              return (
                <div
                  key={col.status}
                  className={`flex w-64 shrink-0 flex-col rounded-xl border border-slate-200/80 ${col.bg}`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/60 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                      <span className={`text-xs font-semibold ${col.accent}`}>
                        {RECRUIT_V2_STATUS_LABEL[col.status]}
                      </span>
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
                      {items.length}
                    </span>
                  </div>
                  <div className="flex-1 space-y-2 p-2.5">
                    {items.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200/80 py-8 text-center text-[11px] text-slate-400">
                        暂无主播
                      </div>
                    ) : (
                      items.map((row) => {
                        const sla = computeGameAccountSla(
                          row.gameAccountStatus,
                          row.gameAccountDeadlineAt,
                          row.gameAccountIssuedAt,
                        );
                        return (
                          <div
                            key={row.id}
                            onClick={() => setSelectedId(row.id)}
                            className="cursor-pointer space-y-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <div
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${avatarTone(row.anchorName)}`}
                                >
                                  {row.anchorName.slice(0, 1)}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-slate-900">
                                    {row.anchorName}
                                  </div>
                                  <div className="truncate text-[10px] text-slate-400">
                                    {RECRUIT_V2_PLATFORM_LABEL[row.platform]}
                                    {row.gameProduct ? ` · ${row.gameProduct}` : ""}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1 text-[10px]">
                              {col.status === "pending_guild_join" && (
                                <span className="rounded bg-teal-50 px-1.5 py-0.5 font-medium text-teal-700">
                                  {RECRUIT_V2_GUILD_STATUS_LABEL[row.guildStatus]}
                                </span>
                              )}
                              {col.status === "open_for_claim" && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                                  {row.claimApplicationCount} 人申请领用
                                </span>
                              )}
                              {col.status === "in_training" && (
                                <span className="rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700">
                                  课程 {row.trainingCompletedCount}/{row.trainingRequiredCount} ·{" "}
                                  {RECRUIT_V2_EXAM_STATUS_LABEL[row.examStatus]}
                                </span>
                              )}
                              {col.status === "pending_game_account" && (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-medium ${
                                    sla.level === "overdue"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-orange-50 text-orange-700"
                                  }`}
                                >
                                  {sla.label}
                                </span>
                              )}
                              {col.status === "live_reviewing" && row.firstLiveDate && (
                                <span className="rounded bg-violet-50 px-1.5 py-0.5 font-medium text-violet-700">
                                  开播 {row.firstLiveDate}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                              <span>商务：{row.recruiterName}</span>
                              <span className="truncate">
                                {row.operatorName ? `运营：${row.operatorName}` : "待分配"}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 弹窗 & 抽屉 */}
      <CandidateCreateModal
        open={createOpen}
        products={products}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          setSelectedId(id);
          void refreshBoard();
        }}
        onOpenExisting={(id) => {
          setCreateOpen(false);
          setSelectedId(id);
        }}
      />

      <CourseManagerModal
        open={courseOpen}
        courses={board.courses}
        onClose={() => setCourseOpen(false)}
        onUpdated={(courses: RecruitV2TrainingCourseView[]) => {
          setBoard((prev) => ({ ...prev, courses }));
          void refreshBoard();
        }}
      />

      <CandidateDetailDrawer
        candidateId={selectedId}
        capabilities={board.capabilities}
        staff={board.staff}
        products={products}
        onClose={() => setSelectedId(null)}
        onMutated={() => void refreshBoard()}
      />
    </div>
  );
}
