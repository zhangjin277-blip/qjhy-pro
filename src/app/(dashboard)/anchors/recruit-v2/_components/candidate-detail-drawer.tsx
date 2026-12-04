"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Gamepad2,
  History,
  Link2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";

import {
  addRecruitV2TrialVideo,
  assignRecruitV2Operator,
  computeGameAccountSla,
  computeReviewDueState,
  confirmRecruitV2Exam,
  confirmRecruitV2GuildJoined,
  deleteRecruitV2Candidate,
  getRecruitV2CandidateDetailAction,
  issueRecruitV2GameAccount,
  reactivateRecruitV2Candidate,
  recordRecruitV2FirstLive,
  RECRUIT_V2_EXAM_STATUS_LABEL,
  RECRUIT_V2_GAME_ACCOUNT_LABEL,
  RECRUIT_V2_GUILD_STATUS_LABEL,
  RECRUIT_V2_PLATFORM_LABEL,
  RECRUIT_V2_REVIEW_14D_LABEL,
  RECRUIT_V2_REVIEW_7D_LABEL,
  RECRUIT_V2_STATUS_LABEL,
  RECRUIT_V2_VIDEO_REVIEW_LABEL,
  requestRecruitV2GameAccount,
  saveRecruitV2Candidate,
  submitRecruitV2ClaimApplication,
  submitRecruitV2Review14d,
  submitRecruitV2Review7d,
  submitRecruitV2VideoReview,
  terminateRecruitV2Candidate,
  toggleRecruitV2TrainingCheck,
  updateRecruitV2GuildInfo,
  withdrawRecruitV2ClaimApplication,
  type RecruitV2CandidateDetail,
  type RecruitV2Capabilities,
  type RecruitV2ExamStatus,
  type RecruitV2Gender,
  type RecruitV2Grade,
  type RecruitV2Platform,
  type RecruitV2Review14dStatus,
  type RecruitV2Review7dStatus,
  type RecruitV2StaffOption,
  type RecruitV2Status,
} from "@/modules/recruit-v2";

type DrawerTab = "base" | "review" | "claim" | "training" | "account" | "live" | "events";

interface Props {
  candidateId: string | null;
  capabilities: RecruitV2Capabilities;
  staff: RecruitV2StaffOption[];
  products: string[];
  onClose: () => void;
  onMutated: () => void;
}

function defaultTabForStatus(status: RecruitV2Status): DrawerTab {
  switch (status) {
    case "pending_trial_video":
      return "base";
    case "pending_video_review":
    case "pending_guild_join":
      return "review";
    case "open_for_claim":
      return "claim";
    case "in_training":
      return "training";
    case "pending_game_account":
      return "account";
    case "pending_first_live":
    case "live_reviewing":
    case "graduated":
      return "live";
    default:
      return "events";
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function CandidateDetailDrawer({
  candidateId,
  capabilities,
  staff,
  products,
  onClose,
  onMutated,
}: Props) {
  const [detail, setDetail] = useState<RecruitV2CandidateDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<DrawerTab>("base");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 1: Base edit + trial video upload
  const [editBase, setEditBase] = useState(false);
  const [baseName, setBaseName] = useState("");
  const [baseWechat, setBaseWechat] = useState("");
  const [basePhone, setBasePhone] = useState("");
  const [baseGender, setBaseGender] = useState<RecruitV2Gender>("unspecified");
  const [basePlatform, setBasePlatform] = useState<RecruitV2Platform>("douyin");
  const [baseGame, setBaseGame] = useState("");
  const [baseSource, setBaseSource] = useState("");
  const [baseNote, setBaseNote] = useState("");
  const [videoMode, setVideoMode] = useState<"nas" | "external_url">("nas");
  const [videoExternalUrl, setVideoExternalUrl] = useState("");
  const [videoNote, setVideoNote] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);

  // Tab 2: Video review & Guild info
  const [reviewDecision, setReviewDecision] = useState<"approved" | "revision_needed" | "rejected">(
    "approved",
  );
  const [reviewNote, setReviewNote] = useState("");
  const [guildDouyinId, setGuildDouyinId] = useState("");
  const [guildRealName, setGuildRealName] = useState("");
  const [guildRealPhone, setGuildRealPhone] = useState("");
  const [guildPolicyNote, setGuildPolicyNote] = useState("");
  const [guildConfirmNote, setGuildConfirmNote] = useState("");

  // Tab 3: Claim application & Lead assign
  const [claimPlan, setClaimPlan] = useState("");
  const [claimSchedule, setClaimSchedule] = useState("");
  const [claimGoal, setClaimGoal] = useState("");
  const [assignOperatorId, setAssignOperatorId] = useState("");
  const [assignNote, setAssignNote] = useState("");

  // Tab 4: Exam confirm
  const [examStatus, setExamStatus] = useState<RecruitV2ExamStatus>("passed");
  const [examScore, setExamScore] = useState("");
  const [examNote, setExamNote] = useState("");

  // Tab 5: Game account request / issue
  const [accGame, setAccGame] = useState("");
  const [accPlatform, setAccPlatform] = useState<RecruitV2Platform>("douyin");
  const [accReq, setAccReq] = useState("");
  const [accReqNote, setAccReqNote] = useState("");
  const [accIssuedInfo, setAccIssuedInfo] = useState("");
  const [accIssueNote, setAccIssueNote] = useState("");

  // Tab 6: First live + 7d / 14d review
  const [firstLiveDate, setFirstLiveDate] = useState("");
  const [r7Status, setR7Status] = useState<RecruitV2Review7dStatus>("passed");
  const [r7Days, setR7Days] = useState("");
  const [r7Hours, setR7Hours] = useState("");
  const [r7Summary, setR7Summary] = useState("");
  const [r7Plan, setR7Plan] = useState("");

  const [r14Status, setR14Status] = useState<RecruitV2Review14dStatus>("passed");
  const [r14Days, setR14Days] = useState("");
  const [r14Hours, setR14Hours] = useState("");
  const [r14Grade, setR14Grade] = useState<RecruitV2Grade | "">("");
  const [r14Summary, setR14Summary] = useState("");
  const [r14NextDate, setR14NextDate] = useState("");

  // Terminate / Reactivate / Delete
  const [showTerminate, setShowTerminate] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [terminateTarget, setTerminateTarget] = useState<"dropped" | "rejected">("dropped");
  const [terminateReason, setTerminateReason] = useState("");
  const [reactivateTarget, setReactivateTarget] = useState<RecruitV2Status>("pending_trial_video");

  function hydrateForms(d: RecruitV2CandidateDetail) {
    setBaseName(d.anchorName);
    setBaseWechat(d.wechatId);
    setBasePhone(d.phone);
    setBaseGender(d.gender);
    setBasePlatform(d.platform);
    setBaseGame(d.gameProduct ?? "");
    setBaseSource(d.sourceChannel ?? "");
    setBaseNote(d.businessNote ?? "");

    setReviewNote(d.videoReviewNote ?? "");
    setGuildDouyinId(d.guildDouyinId ?? "");
    setGuildRealName(d.guildRealName ?? d.anchorName ?? "");
    setGuildRealPhone(d.guildRealPhone ?? d.phone ?? "");
    setGuildPolicyNote(d.guildPolicyNote ?? "");
    setGuildConfirmNote("");

    const myClaim = d.claimApplications.find(
      (c) => c.applicantUserId === capabilities.actorUserId && c.status !== "withdrawn",
    );
    setClaimPlan(myClaim?.planContent ?? "");
    setClaimSchedule(myClaim?.schedulePlan ?? "");
    setClaimGoal(myClaim?.expectedGoal ?? "");
    setAssignOperatorId(d.operatorUserId ?? "");
    setAssignNote(d.assignNote ?? "");

    setExamStatus(d.examStatus === "pending" ? "passed" : d.examStatus);
    setExamScore(d.examScore != null ? String(d.examScore) : "");
    setExamNote(d.examNote ?? "");

    setAccGame(d.gameAccountGame ?? d.gameProduct ?? "");
    setAccPlatform((d.gameAccountPlatform as RecruitV2Platform) || d.platform);
    setAccReq(d.gameAccountRequirement ?? "");
    setAccReqNote(d.gameAccountRequestNote ?? "");
    setAccIssuedInfo(d.gameAccountIssuedInfo ?? "");
    setAccIssueNote(d.gameAccountIssueNote ?? "");

    setFirstLiveDate(d.firstLiveDate ?? "");
    setR7Status(d.review7dStatus === "pending" ? "passed" : d.review7dStatus);
    setR7Days(d.review7dLiveDays != null ? String(d.review7dLiveDays) : "");
    setR7Hours(d.review7dAvgHours ?? "");
    setR7Summary(d.review7dSummary ?? "");
    setR7Plan(d.review7dActionPlan ?? "");

    setR14Status(d.review14dStatus === "pending" ? "passed" : d.review14dStatus);
    setR14Days(d.review14dLiveDays != null ? String(d.review14dLiveDays) : "");
    setR14Hours(d.review14dAvgHours ?? "");
    setR14Grade(d.review14dGrade ?? "");
    setR14Summary(d.review14dSummary ?? "");
    setR14NextDate("");
  }

  async function reload(id: string, switchTab = false) {
    setLoading(true);
    try {
      const data = await getRecruitV2CandidateDetailAction({ id });
      setDetail(data);
      hydrateForms(data);
      if (switchTab) setTab(defaultTabForStatus(data.status));
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "加载候选人详情失败",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!candidateId) {
      setDetail(null);
      setBanner(null);
      setEditBase(false);
      setShowTerminate(false);
      return;
    }
    setBanner(null);
    setEditBase(false);
    setShowTerminate(false);
    setShowDeleteConfirm(false);
    void reload(candidateId, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateId]);

  if (!candidateId) return null;

  function copyText(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  }

  async function runMutation(
    fn: () => Promise<{ ok: boolean; error?: string }>,
    successMsg: string,
  ) {
    if (!detail) return;
    setBanner(null);
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) {
      setBanner({ kind: "error", text: res.error ?? "操作失败" });
      return;
    }
    setBanner({ kind: "ok", text: successMsg });
    await reload(detail.id, false);
    onMutated();
  }

  function handleNasVideoUpload(file: File) {
    if (!detail) return;
    setBanner(null);
    setUploadingVideo(true);
    setUploadProgress(0);
    const form = new FormData();
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/recruit-v2/upload");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = async () => {
      setUploadingVideo(false);
      try {
        const res = JSON.parse(xhr.responseText) as {
          ok: boolean;
          error?: string;
          storagePath?: string;
          fileName?: string;
          fileSize?: number;
          mimeType?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && res.ok && res.storagePath) {
          setUploadProgress(null);
          await runMutation(
            () =>
              addRecruitV2TrialVideo({
                candidateId: detail.id,
                sourceType: "nas",
                storagePath: res.storagePath,
                fileName: res.fileName ?? file.name,
                fileSize: res.fileSize ?? file.size,
                mimeType: res.mimeType ?? file.type,
                note: videoNote || null,
              }),
            "试播视频已上传并提交运营审核",
          );
          setVideoNote("");
        } else {
          setUploadProgress(null);
          setBanner({ kind: "error", text: res.error ?? "视频上传失败" });
        }
      } catch {
        setUploadProgress(null);
        setBanner({ kind: "error", text: "上传响应解析失败" });
      }
    };
    xhr.onerror = () => {
      setUploadingVideo(false);
      setUploadProgress(null);
      setBanner({ kind: "error", text: "网络异常，视频上传失败" });
    };
    xhr.send(form);
  }

  const sla = detail
    ? computeGameAccountSla(
        detail.gameAccountStatus,
        detail.gameAccountDeadlineAt,
        detail.gameAccountIssuedAt,
      )
    : null;
  const due7 = detail
    ? computeReviewDueState(detail.review7dDueDate, detail.review7dStatus, "7天")
    : null;
  const due14 = detail
    ? computeReviewDueState(detail.review14dDueDate, detail.review14dStatus, "14天")
    : null;

  const isClosed =
    detail?.status === "rejected" || detail?.status === "dropped" || detail?.status === "graduated";

  const stepIndexForStatus = (status: RecruitV2Status): number => {
    switch (status) {
      case "pending_trial_video":
        return 0;
      case "pending_video_review":
      case "pending_guild_join":
        return 1;
      case "open_for_claim":
        return 2;
      case "in_training":
        return 3;
      case "pending_game_account":
        return 4;
      case "pending_first_live":
      case "live_reviewing":
        return 5;
      case "graduated":
        return 6;
      default:
        return -1;
    }
  };
  const currentStepIdx = detail ? stepIndexForStatus(detail.status) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[2px] transition-opacity"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-white via-white to-blue-50/60 px-6 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 text-base font-bold text-white shadow-sm shadow-blue-500/20">
              {(detail?.anchorName ?? "…").slice(0, 1)}
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight text-slate-900">
                  {detail?.anchorName ?? "加载中..."}
                </h2>
                {detail && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-blue-200/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    {RECRUIT_V2_STATUS_LABEL[detail.status]}
                  </span>
                )}
                {detail && (
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white">
                    {RECRUIT_V2_PLATFORM_LABEL[detail.platform]}
                  </span>
                )}
                {detail?.gameProduct && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                    {detail.gameProduct}
                  </span>
                )}
              </div>
              {detail && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => copyText("wx", detail.wechatId)}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200/80 transition-colors hover:text-blue-600 hover:ring-blue-300"
                  >
                    微信：{detail.wechatId}
                    {copiedKey === "wx" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText("phone", detail.phone)}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200/80 transition-colors hover:text-blue-600 hover:ring-blue-300"
                  >
                    电话：{detail.phone}
                    {copiedKey === "phone" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-400" />
                    )}
                  </button>
                  <span>商务：{detail.recruiterName}</span>
                  <span>·</span>
                  <span>
                    运营：
                    <strong className="font-medium text-slate-700">
                      {detail.operatorName ?? "未分配"}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {detail && capabilities.canTerminate && !isClosed && (
              <button
                type="button"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setShowTerminate((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                淘汰/流失
              </button>
            )}
            {detail &&
              (capabilities.canTerminate ||
                (capabilities.canCreateCandidate &&
                  detail.recruiterUserId === capabilities.actorUserId)) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowTerminate(false);
                    setShowDeleteConfirm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  删除
                </button>
              )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 永久删除二次确认区 */}
        {detail && showDeleteConfirm && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-6 py-3 text-xs text-red-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                确认永久删除主播「<strong>{detail.anchorName}</strong>
                」及其试播视频、领用方案、培训与复评记录？此操作不可恢复。
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBanner(null);
                  setBusy(true);
                  const res = await deleteRecruitV2Candidate({ id: detail.id });
                  setBusy(false);
                  if (!res.ok) {
                    setBanner({ kind: "error", text: res.error });
                    return;
                  }
                  setShowDeleteConfirm(false);
                  onMutated();
                  onClose();
                }}
                className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busy ? "删除中..." : "确认删除"}
              </button>
            </div>
          </div>
        )}

        {/* 终止/流失确认区 */}
        {detail && showTerminate && !isClosed && (
          <div className="space-y-2 border-b border-red-200 bg-red-50/70 px-5 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium text-red-800">终止流程：</span>
              <label className="inline-flex items-center gap-1">
                <input
                  type="radio"
                  checked={terminateTarget === "dropped"}
                  onChange={() => setTerminateTarget("dropped")}
                />
                中途流失/放弃
              </label>
              <label className="inline-flex items-center gap-1">
                <input
                  type="radio"
                  checked={terminateTarget === "rejected"}
                  onChange={() => setTerminateTarget("rejected")}
                />
                淘汰终止
              </label>
            </div>
            <div className="flex gap-2">
              <input
                value={terminateReason}
                onChange={(e) => setTerminateReason(e.target.value)}
                placeholder="请填写流失或淘汰原因（必填）"
                className="flex-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-red-400"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runMutation(async () => {
                    const r = await terminateRecruitV2Candidate({
                      candidateId: detail.id,
                      targetStatus: terminateTarget,
                      reason: terminateReason,
                    });
                    if (r.ok) {
                      setShowTerminate(false);
                      setTerminateReason("");
                    }
                    return r;
                  }, "已更新候选人状态")
                }
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                确认终止
              </button>
            </div>
          </div>
        )}

        {/* 已淘汰/流失时展示恢复栏 */}
        {detail && (detail.status === "rejected" || detail.status === "dropped") && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
            <div>
              <strong>{RECRUIT_V2_STATUS_LABEL[detail.status]}</strong>
              {detail.closedReason ? `：${detail.closedReason}` : ""}
            </div>
            {capabilities.canTerminate && (
              <div className="flex items-center gap-1.5">
                <select
                  value={reactivateTarget}
                  onChange={(e) => setReactivateTarget(e.target.value as RecruitV2Status)}
                  className="rounded border border-amber-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="pending_trial_video">待传试播</option>
                  <option value="pending_video_review">待审试播</option>
                  <option value="pending_guild_join">待入会确认</option>
                  <option value="open_for_claim">待领用分配</option>
                  <option value="in_training">培训考试中</option>
                  <option value="pending_game_account">游戏账号(24h)</option>
                  <option value="live_reviewing">开播复评中</option>
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runMutation(
                      () =>
                        reactivateRecruitV2Candidate({
                          candidateId: detail.id,
                          targetStatus: reactivateTarget,
                        }),
                      "已重新激活该候选人",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
                >
                  <RotateCcw className="h-3 w-3" />
                  重新激活
                </button>
              </div>
            )}
          </div>
        )}

        {/* 6 步可视化流程 Stepper + 日志入口 */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200/80 bg-white px-5 py-2.5 text-xs">
          {(
            [
              ["base", "基础与试播", Video],
              ["review", "审试播&入会", CheckCircle2],
              ["claim", "领用与分配", Users],
              ["training", "培训与考试", BookOpen],
              ["account", "游戏账号24h", Gamepad2],
              ["live", "7/14天复评", Award],
            ] as const
          ).map(([key, label], idx) => {
            const isSelected = tab === key;
            const isDone = currentStepIdx > idx;
            const isCurrent = currentStepIdx === idx;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-all ${
                  isSelected
                    ? "bg-blue-600 text-white shadow-xs shadow-blue-500/25"
                    : isCurrent
                      ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                      : isDone
                        ? "bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50"
                        : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                <span
                  className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : isDone
                        ? "bg-emerald-500 text-white"
                        : isCurrent
                          ? "bg-blue-600 text-white"
                          : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isDone ? <Check className="h-2.5 w-2.5" /> : idx + 1}
                </span>
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
              tab === "events"
                ? "bg-slate-900 text-white"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            日志
          </button>
        </div>

        {banner && (
          <div
            className={`mx-5 mt-3 rounded-lg border px-3 py-2 text-xs ${
              banner.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* 主内容区 */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-5 py-4">
          {loading && !detail ? (
            <div className="py-16 text-center text-sm text-slate-400">正在加载候选人信息...</div>
          ) : !detail ? null : (
            <>
              {/* TAB 1: 基础信息 & 试播视频 */}
              {tab === "base" && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-800">商务建档信息</h3>
                      {capabilities.canCreateCandidate && (
                        <button
                          type="button"
                          onClick={() => setEditBase((v) => !v)}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          {editBase ? "取消编辑" : "编辑资料"}
                        </button>
                      )}
                    </div>
                    {editBase ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">姓名 *</span>
                            <input
                              value={baseName}
                              onChange={(e) => setBaseName(e.target.value)}
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">微信号 *</span>
                            <input
                              value={baseWechat}
                              onChange={(e) => setBaseWechat(e.target.value)}
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">联系电话 *</span>
                            <input
                              value={basePhone}
                              onChange={(e) => setBasePhone(e.target.value)}
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">性别</span>
                            <select
                              value={baseGender}
                              onChange={(e) => setBaseGender(e.target.value as RecruitV2Gender)}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="unspecified">未填</option>
                              <option value="female">女</option>
                              <option value="male">男</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">平台</span>
                            <select
                              value={basePlatform}
                              onChange={(e) => setBasePlatform(e.target.value as RecruitV2Platform)}
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="douyin">抖音</option>
                              <option value="kuaishou">快手</option>
                              <option value="other">其他</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">意向游戏</span>
                            <input
                              list="drawer-products"
                              value={baseGame}
                              onChange={(e) => setBaseGame(e.target.value)}
                              className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                            />
                            <datalist id="drawer-products">
                              {products.map((p) => (
                                <option key={p} value={p} />
                              ))}
                            </datalist>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">来源渠道</span>
                            <input
                              value={baseSource}
                              onChange={(e) => setBaseSource(e.target.value)}
                              className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                            />
                          </label>
                        </div>
                        <label className="block space-y-1 text-xs">
                          <span className="text-slate-600">商务备注</span>
                          <textarea
                            rows={2}
                            value={baseNote}
                            onChange={(e) => setBaseNote(e.target.value)}
                            className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </label>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(async () => {
                                const r = await saveRecruitV2Candidate({
                                  id: detail.id,
                                  anchorName: baseName,
                                  wechatId: baseWechat,
                                  phone: basePhone,
                                  gender: baseGender,
                                  platform: basePlatform,
                                  gameProduct: baseGame || null,
                                  sourceChannel: baseSource || null,
                                  businessNote: baseNote || null,
                                });
                                if (r.ok) setEditBase(false);
                                return r;
                              }, "基础资料已更新")
                            }
                            className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary/90"
                          >
                            保存资料
                          </button>
                        </div>
                      </div>
                    ) : (
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                        <div>
                          <dt className="text-slate-400">主播姓名</dt>
                          <dd className="font-medium text-slate-800">{detail.anchorName}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">微信号</dt>
                          <dd className="font-medium text-slate-800">{detail.wechatId}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">联系电话</dt>
                          <dd className="font-medium text-slate-800">{detail.phone}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">平台 / 游戏</dt>
                          <dd className="text-slate-700">
                            {RECRUIT_V2_PLATFORM_LABEL[detail.platform]}
                            {detail.gameProduct ? ` / ${detail.gameProduct}` : ""}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">来源渠道</dt>
                          <dd className="text-slate-700">{detail.sourceChannel ?? "-"}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-400">建档时间</dt>
                          <dd className="text-slate-700">{formatDateTime(detail.createdAt)}</dd>
                        </div>
                        {detail.businessNote && (
                          <div className="col-span-full">
                            <dt className="text-slate-400">商务备注</dt>
                            <dd className="mt-0.5 whitespace-pre-wrap text-slate-700">
                              {detail.businessNote}
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </div>

                  {/* 上传新试播视频 */}
                  {capabilities.canCreateCandidate && (
                    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-800">
                          上传试播视频（支持多版本补传/重录）
                        </h3>
                        <div className="flex items-center gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => setVideoMode("nas")}
                            className={`rounded px-2.5 py-1 ${
                              videoMode === "nas"
                                ? "bg-primary text-white"
                                : "bg-white text-slate-600"
                            }`}
                          >
                            上传视频文件
                          </button>
                          <button
                            type="button"
                            onClick={() => setVideoMode("external_url")}
                            className={`rounded px-2.5 py-1 ${
                              videoMode === "external_url"
                                ? "bg-primary text-white"
                                : "bg-white text-slate-600"
                            }`}
                          >
                            粘贴外链
                          </button>
                        </div>
                      </div>
                      <input
                        value={videoNote}
                        onChange={(e) => setVideoNote(e.target.value)}
                        placeholder="试播视频说明（选填，如：第2次试播已优化灯光）"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                      />
                      {videoMode === "nas" ? (
                        <div className="space-y-2">
                          <input
                            ref={videoFileRef}
                            type="file"
                            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.avi,.mkv,.m4v"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleNasVideoUpload(f);
                              e.target.value = "";
                            }}
                          />
                          <button
                            type="button"
                            disabled={uploadingVideo || busy}
                            onClick={() => videoFileRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {uploadingVideo
                              ? `上传中 ${uploadProgress ?? 0}%`
                              : "选择并上传试播视频"}
                          </button>
                          {uploadingVideo && uploadProgress !== null && (
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full bg-primary transition-all"
                                style={{ width: `${uploadProgress}%` }}
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            value={videoExternalUrl}
                            onChange={(e) => setVideoExternalUrl(e.target.value)}
                            placeholder="粘贴视频链接（网盘 / 飞书 / 钉钉等）"
                            className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(async () => {
                                const r = await addRecruitV2TrialVideo({
                                  candidateId: detail.id,
                                  sourceType: "external_url",
                                  externalUrl: videoExternalUrl,
                                  note: videoNote || null,
                                });
                                if (r.ok) {
                                  setVideoExternalUrl("");
                                  setVideoNote("");
                                }
                                return r;
                              }, "试播视频链接已提交")
                            }
                            className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                          >
                            提交链接
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 试播视频列表 */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-800">
                      已上传试播视频（{detail.trialVideos.length}）
                    </h3>
                    {detail.trialVideos.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                        暂未上传试播视频
                      </div>
                    ) : (
                      detail.trialVideos.map((v) => (
                        <div
                          key={v.id}
                          className="space-y-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                                v{v.version}
                              </span>
                              <span className="font-medium text-slate-800">
                                {v.fileName ??
                                  (v.sourceType === "external_url" ? "外部视频链接" : "试播视频")}
                              </span>
                              {v.fileSize ? (
                                <span className="text-slate-400">
                                  {(v.fileSize / 1024 / 1024).toFixed(1)} MB
                                </span>
                              ) : null}
                            </div>
                            <span className="text-slate-400">
                              {v.uploadedByName} · {formatDateTime(v.createdAt)}
                            </span>
                          </div>
                          {v.note && <p className="text-xs text-slate-600">说明：{v.note}</p>}
                          {v.sourceType === "nas" && v.storagePath ? (
                            <video
                              controls
                              preload="metadata"
                              className="max-h-72 w-full rounded-md bg-black"
                              src={`/api/recruit-v2/media?path=${encodeURIComponent(v.storagePath)}`}
                            />
                          ) : v.externalUrl ? (
                            <a
                              href={v.externalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-primary hover:underline"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              打开外部试播视频
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: 试播审核 & 入会信息 */}
              {tab === "review" && (
                <div className="space-y-5">
                  {/* 最新试播视频快捷预览 */}
                  {detail.trialVideos[0] ? (
                    <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          最新试播视频（v{detail.trialVideos[0].version}）
                        </span>
                        <span className="text-slate-400">
                          审核状态：{RECRUIT_V2_VIDEO_REVIEW_LABEL[detail.videoReviewStatus]}
                        </span>
                      </div>
                      {detail.trialVideos[0].sourceType === "nas" &&
                      detail.trialVideos[0].storagePath ? (
                        <video
                          controls
                          preload="metadata"
                          className="max-h-64 w-full rounded-md bg-black"
                          src={`/api/recruit-v2/media?path=${encodeURIComponent(detail.trialVideos[0].storagePath)}`}
                        />
                      ) : detail.trialVideos[0].externalUrl ? (
                        <a
                          href={detail.trialVideos[0].externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
                        >
                          打开外部视频链接 <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                      商务尚未上传试播视频，可提醒商务先在「1.基础与试播」中上传。
                    </div>
                  )}

                  {/* 1. 负责人审核试播视频（通过后进入待入会，不直接跳运营领用） */}
                  {capabilities.canReviewVideo && (
                    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-800">
                          1. 负责人审核试播视频
                        </h3>
                        {detail.videoReviewedAt && (
                          <span className="text-[11px] text-slate-400">
                            上次审核：{detail.videoReviewerName ?? "-"} ·{" "}
                            {formatDateTime(detail.videoReviewedAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {(
                          [
                            ["approved", "审核通过（进入商务填写入会信息）"],
                            ["revision_needed", "退回重录"],
                            ["rejected", "不通过（淘汰）"],
                          ] as const
                        ).map(([k, label]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setReviewDecision(k)}
                            className={`rounded-lg border px-3.5 py-1.5 font-medium transition-colors ${
                              reviewDecision === k
                                ? k === "approved"
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : k === "revision_needed"
                                    ? "border-amber-600 bg-amber-600 text-white"
                                    : "border-red-600 bg-red-600 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <label className="block space-y-1 text-xs">
                        <span className="text-slate-700">
                          审核意见{" "}
                          {reviewDecision !== "approved" && <span className="text-red-500">*</span>}
                        </span>
                        <textarea
                          rows={2}
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="填写形象、表达、画面、网感等评价或退回修改意见"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                      </label>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              () =>
                                submitRecruitV2VideoReview({
                                  candidateId: detail.id,
                                  decision: reviewDecision,
                                  reviewNote: reviewNote || null,
                                }),
                              reviewDecision === "approved"
                                ? "试播审核已通过，下一步由商务填写入会信息"
                                : "试播审核结论已保存",
                            )
                          }
                          className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
                        >
                          提交审核结论
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 2. 审核通过后：商务填写入会信息 + 3. 负责人拉公会确认入会 */}
                  {detail.videoReviewStatus !== "approved" ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-5 text-center text-xs text-slate-500">
                      负责人审核试播视频通过后，将由
                      <strong className="text-slate-700">商务填写入会信息</strong>
                      （抖音号、实名人、实名手机号、政策备注），随后由负责人拉公会确认入会
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-800">
                              2. 商务填写入会信息
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                detail.guildStatus === "joined"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : detail.guildStatus === "sent"
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {RECRUIT_V2_GUILD_STATUS_LABEL[detail.guildStatus]}
                            </span>
                          </div>
                          {detail.guildDouyinId && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  "guild",
                                  [
                                    `主播：${detail.anchorName}`,
                                    `抖音号：${detail.guildDouyinId ?? ""}`,
                                    `实名人：${detail.guildRealName ?? ""}`,
                                    `实名手机号：${detail.guildRealPhone ?? ""}`,
                                    detail.guildPolicyNote
                                      ? `政策备注：${detail.guildPolicyNote}`
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join("\n"),
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-blue-400 hover:text-blue-600"
                            >
                              {copiedKey === "guild" ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" /> 已复制
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> 复制入会信息
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <label className="space-y-1 text-xs">
                            <span className="font-medium text-slate-700">
                              抖音号 <span className="text-red-500">*</span>
                            </span>
                            <input
                              value={guildDouyinId}
                              onChange={(e) => setGuildDouyinId(e.target.value)}
                              placeholder="填写主播抖音号"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="font-medium text-slate-700">
                              实名人 <span className="text-red-500">*</span>
                            </span>
                            <input
                              value={guildRealName}
                              onChange={(e) => setGuildRealName(e.target.value)}
                              placeholder="实名认证姓名"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="font-medium text-slate-700">
                              实名手机号 <span className="text-red-500">*</span>
                            </span>
                            <input
                              value={guildRealPhone}
                              onChange={(e) => setGuildRealPhone(e.target.value)}
                              placeholder="实名绑定手机号"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </label>
                        </div>

                        <label className="block space-y-1 text-xs">
                          <span className="font-medium text-slate-700">政策备注</span>
                          <textarea
                            rows={3}
                            value={guildPolicyNote}
                            onChange={(e) => setGuildPolicyNote(e.target.value)}
                            placeholder="例如：和主播谈的游戏分成比例、音浪分成比例、保底/排班政策等"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </label>

                        {(capabilities.canCreateCandidate ||
                          capabilities.canReviewVideo ||
                          capabilities.canAssignClaim) && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runMutation(
                                  () =>
                                    updateRecruitV2GuildInfo({
                                      candidateId: detail.id,
                                      guildDouyinId,
                                      guildRealName,
                                      guildRealPhone,
                                      guildPolicyNote: guildPolicyNote || null,
                                    }),
                                  "入会信息已提交，等待负责人拉公会确认入会",
                                )
                              }
                              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
                            >
                              {detail.guildDouyinId
                                ? "更新入会信息"
                                : "提交入会信息（通知负责人拉公会）"}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* 3. 负责人拉公会确认入会（确认后才进入运营领用分配） */}
                      <div className="space-y-3 rounded-xl border border-emerald-200/80 bg-white p-4 shadow-2xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-800">
                            3. 负责人拉公会确认入会
                          </h3>
                          {detail.guildStatus === "joined" && detail.guildJoinedAt && (
                            <span className="text-xs font-medium text-emerald-700">
                              已于 {formatDateTime(detail.guildJoinedAt)} 确认入会
                            </span>
                          )}
                        </div>

                        {detail.guildStatus === "joined" ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-xs text-emerald-800">
                            该主播已完成公会入会确认，现已进入「<strong>3. 领用与分配</strong>
                            」阶段，可由运营提交方案申请领用。
                          </div>
                        ) : !detail.guildDouyinId ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-800">
                            等待商务填写「抖音号、实名人、实名手机号与政策备注」后，负责人方可拉公会并确认入会。
                          </div>
                        ) : (
                          <>
                            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700">
                              <div>
                                抖音号：<strong>{detail.guildDouyinId}</strong> · 实名人：
                                <strong>{detail.guildRealName}</strong> · 实名手机：
                                <strong>{detail.guildRealPhone}</strong>
                              </div>
                              {detail.guildPolicyNote && (
                                <div className="mt-1 whitespace-pre-wrap text-slate-600">
                                  政策备注：{detail.guildPolicyNote}
                                </div>
                              )}
                            </div>
                            {(capabilities.canReviewVideo || capabilities.canAssignClaim) && (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  value={guildConfirmNote}
                                  onChange={(e) => setGuildConfirmNote(e.target.value)}
                                  placeholder="拉公会确认备注（选填）"
                                  className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runMutation(
                                      () =>
                                        confirmRecruitV2GuildJoined({
                                          candidateId: detail.id,
                                          confirmNote: guildConfirmNote || null,
                                        }),
                                      "已确认拉公会入会，主播正式进入「运营领用分配」池",
                                    )
                                  }
                                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  确认已拉公会入会（进入运营领用）
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: 运营领用与负责人分配 */}
              {tab === "claim" && (
                <div className="space-y-5">
                  {/* 当前归属运营信息 */}
                  {detail.operatorUserId && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-emerald-700" />
                        <span>
                          已分配归属运营：
                          <strong className="text-emerald-900">{detail.operatorName}</strong>
                          {detail.assignedByName
                            ? `（由 ${detail.assignedByName} 于 ${formatDateTime(detail.assignedAt)} 分配）`
                            : ""}
                        </span>
                      </div>
                      {detail.assignNote && (
                        <span className="text-emerald-800">备注：{detail.assignNote}</span>
                      )}
                    </div>
                  )}

                  {/* 运营提交领用申请与方案规划 */}
                  {capabilities.canApplyClaim && detail.status === "open_for_claim" && (
                    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                      <h3 className="text-sm font-semibold text-slate-800">
                        {detail.myClaimApplied
                          ? "修改我的领用方案规划"
                          : "申请领用该主播（提交方案规划）"}
                      </h3>
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700">
                          孵化 / 带教方案规划 <span className="text-red-500">*</span>
                        </span>
                        <textarea
                          rows={3}
                          value={claimPlan}
                          onChange={(e) => setClaimPlan(e.target.value)}
                          placeholder="说明人设定位、内容/游戏方向、冷启动打法与带教计划"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                        />
                      </label>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="space-y-1 text-xs">
                          <span className="text-slate-700">排班与起号节奏（选填）</span>
                          <input
                            value={claimSchedule}
                            onChange={(e) => setClaimSchedule(e.target.value)}
                            placeholder="如：每日晚8-12点，首周日播4h"
                            className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="text-slate-700">预期目标 / 所需资源（选填）</span>
                          <input
                            value={claimGoal}
                            onChange={(e) => setClaimGoal(e.target.value)}
                            placeholder="如：14天日均在线30+，需剪辑配合"
                            className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        {detail.myClaimApplied && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(
                                () => withdrawRecruitV2ClaimApplication({ candidateId: detail.id }),
                                "已撤回领用申请",
                              )
                            }
                            className="rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            撤回申请
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              () =>
                                submitRecruitV2ClaimApplication({
                                  candidateId: detail.id,
                                  planContent: claimPlan,
                                  schedulePlan: claimSchedule || null,
                                  expectedGoal: claimGoal || null,
                                }),
                              "领用方案已提交，等待负责人分配",
                            )
                          }
                          className="rounded-md bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                        >
                          {detail.myClaimApplied ? "更新方案" : "提交领用申请"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 多人申请列表 & 负责人方案对比分配 */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-800">
                        运营领用申请与方案对比（{detail.claimApplications.length}）
                      </h3>
                    </div>
                    {detail.claimApplications.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                        暂无运营提交领用申请
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {detail.claimApplications.map((app) => (
                          <div
                            key={app.id}
                            className={`space-y-2 rounded-lg border p-3.5 text-xs ${
                              app.status === "selected"
                                ? "border-emerald-300 bg-emerald-50/40"
                                : app.status === "withdrawn"
                                  ? "border-slate-200 bg-slate-50 opacity-60"
                                  : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900">
                                  {app.applicantName}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    app.status === "selected"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : app.status === "not_selected"
                                        ? "bg-slate-100 text-slate-500"
                                        : app.status === "withdrawn"
                                          ? "bg-slate-100 text-slate-400"
                                          : "bg-blue-50 text-blue-700"
                                  }`}
                                >
                                  {app.status === "selected"
                                    ? "已选中"
                                    : app.status === "not_selected"
                                      ? "未选中"
                                      : app.status === "withdrawn"
                                        ? "已撤回"
                                        : "待分配"}
                                </span>
                              </div>
                              <span className="text-slate-400">
                                {formatDateTime(app.updatedAt)}
                              </span>
                            </div>
                            <div className="whitespace-pre-wrap rounded bg-slate-50 p-2.5 text-slate-700">
                              {app.planContent}
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                              {app.schedulePlan && <span>排班节奏：{app.schedulePlan}</span>}
                              {app.expectedGoal && <span>预期目标：{app.expectedGoal}</span>}
                            </div>
                            {capabilities.canAssignClaim && app.status === "pending" && (
                              <div className="flex justify-end pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runMutation(
                                      () =>
                                        assignRecruitV2Operator({
                                          candidateId: detail.id,
                                          operatorUserId: app.applicantUserId,
                                          claimApplicationId: app.id,
                                          assignNote: assignNote || null,
                                        }),
                                      `已分配给 ${app.applicantName}，进入培训阶段`,
                                    )
                                  }
                                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  确认分配给 {app.applicantName}
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 负责人直接指派 / 改派运营 */}
                  {capabilities.canAssignClaim && (
                    <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                      <h4 className="text-xs font-semibold text-slate-700">
                        {detail.operatorUserId
                          ? "负责人改派运营"
                          : "负责人直接指派运营（无需申请）"}
                      </h4>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={assignOperatorId}
                          onChange={(e) => setAssignOperatorId(e.target.value)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">选择归属运营</option>
                          {staff.map((s) => (
                            <option key={s.userId} value={s.userId}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        <input
                          value={assignNote}
                          onChange={(e) => setAssignNote(e.target.value)}
                          placeholder="分配说明/改派原因（选填）"
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || !assignOperatorId}
                          onClick={() =>
                            runMutation(
                              () =>
                                assignRecruitV2Operator({
                                  candidateId: detail.id,
                                  operatorUserId: assignOperatorId,
                                  assignNote: assignNote || null,
                                }),
                              "运营分配已更新",
                            )
                          }
                          className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-50"
                        >
                          确认指派
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: 培训课程勾选 + 考试确认 */}
              {tab === "training" && (
                <div className="space-y-5">
                  <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-800">
                        培训课程学习勾选（必修已完成 {detail.trainingCompletedCount}/
                        {detail.trainingRequiredCount}）
                      </h3>
                      <span className="text-xs text-slate-400">勾选即自动保存</span>
                    </div>
                    <div className="space-y-1.5">
                      {detail.trainingChecks.map((item) => (
                        <label
                          key={item.courseId}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                            item.completed
                              ? "border-emerald-200 bg-emerald-50/40"
                              : "border-slate-200 bg-white hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 accent-emerald-600"
                            disabled={!capabilities.canManageTraining || busy}
                            checked={item.completed}
                            onChange={(e) =>
                              runMutation(
                                () =>
                                  toggleRecruitV2TrainingCheck({
                                    candidateId: detail.id,
                                    courseId: item.courseId,
                                    completed: e.target.checked,
                                  }),
                                e.target.checked
                                  ? `已勾选完成「${item.title}」`
                                  : `已取消「${item.title}」完成标记`,
                              )
                            }
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-medium ${item.completed ? "text-emerald-900" : "text-slate-800"}`}
                              >
                                {item.title}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                {item.category}
                              </span>
                              {item.isRequired && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                                  必修
                                </span>
                              )}
                              {item.resourceUrl && (
                                <a
                                  href={item.resourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline"
                                >
                                  课件 <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-slate-500">{item.description}</p>
                            )}
                            {item.completed && item.checkedByName && (
                              <p className="text-[11px] text-emerald-700">
                                已确认：{item.checkedByName} · {formatDateTime(item.checkedAt)}
                              </p>
                            )}
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* 考试确认 */}
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-800">培训考试确认</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          detail.examStatus === "passed"
                            ? "bg-emerald-100 text-emerald-700"
                            : detail.examStatus === "failed"
                              ? "bg-red-100 text-red-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {RECRUIT_V2_EXAM_STATUS_LABEL[detail.examStatus]}
                      </span>
                    </div>
                    {detail.examPassedAt && (
                      <p className="text-xs text-emerald-700">
                        考试通过时间：{formatDateTime(detail.examPassedAt)}（确认人：
                        {detail.examConfirmedByName ?? "-"}）
                      </p>
                    )}
                    {capabilities.canManageTraining && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">考试结论</span>
                            <select
                              value={examStatus}
                              onChange={(e) => setExamStatus(e.target.value as RecruitV2ExamStatus)}
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="passed">考试通过（进入账号申请）</option>
                              <option value="failed">未通过（待补考）</option>
                              <option value="pending">待考试</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">考试分数（选填）</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={examScore}
                              onChange={(e) => setExamScore(e.target.value)}
                              placeholder="0-100"
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </label>
                          <label className="space-y-1 text-xs">
                            <span className="text-slate-600">考试备注（选填）</span>
                            <input
                              value={examNote}
                              onChange={(e) => setExamNote(e.target.value)}
                              placeholder="薄弱点或补考说明"
                              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                            />
                          </label>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runMutation(
                                () =>
                                  confirmRecruitV2Exam({
                                    candidateId: detail.id,
                                    examStatus,
                                    examScore: examScore.trim() ? Number(examScore) : null,
                                    examNote: examNote || null,
                                  }),
                                "考试结果已保存",
                              )
                            }
                            className="rounded-md bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                          >
                            保存考试结果
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: 游戏账号申请（24h SLA） */}
              {tab === "account" && (
                <div className="space-y-5">
                  {/* 24h SLA 状态条 */}
                  {sla && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-xs ${
                        sla.level === "overdue"
                          ? "border-red-300 bg-red-50 text-red-800"
                          : sla.level === "warning"
                            ? "border-amber-300 bg-amber-50 text-amber-900"
                            : sla.level === "completed"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium">
                        {sla.level === "overdue" ? (
                          <AlertTriangle className="h-4 w-4 text-red-600" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                        <span>
                          账号状态：{RECRUIT_V2_GAME_ACCOUNT_LABEL[detail.gameAccountStatus]} ·{" "}
                          <strong>{sla.label}</strong>
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] opacity-85">
                        <span>考试通过：{formatDateTime(detail.examPassedAt)}</span>
                        <span>申请时间：{formatDateTime(detail.gameAccountRequestedAt)}</span>
                        <span>24h截止：{formatDateTime(detail.gameAccountDeadlineAt)}</span>
                      </div>
                    </div>
                  )}

                  {/* 运营提交游戏账号申请 */}
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <h3 className="text-sm font-semibold text-slate-800">
                      1. 运营提交游戏账号申请
                    </h3>
                    {detail.examStatus !== "passed" && (
                      <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        需先在「4.培训与考试」中确认考试通过后，方可提交游戏账号申请。
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">申请游戏 / 产品 *</span>
                        <input
                          list="acc-products"
                          value={accGame}
                          onChange={(e) => setAccGame(e.target.value)}
                          placeholder="如：捕鱼大作战 / 造化仙府"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                        <datalist id="acc-products">
                          {products.map((p) => (
                            <option key={p} value={p} />
                          ))}
                        </datalist>
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">直播平台</span>
                        <select
                          value={accPlatform}
                          onChange={(e) => setAccPlatform(e.target.value as RecruitV2Platform)}
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="douyin">抖音</option>
                          <option value="kuaishou">快手</option>
                          <option value="other">其他</option>
                        </select>
                      </label>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">区服 / 账号类型要求</span>
                      <input
                        value={accReq}
                        onChange={(e) => setAccReq(e.target.value)}
                        placeholder="例如：官服新号 / 指定渠道号 / 实名要求"
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">申请备注</span>
                      <textarea
                        rows={2}
                        value={accReqNote}
                        onChange={(e) => setAccReqNote(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    {capabilities.canRequestGameAccount && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy || detail.examStatus !== "passed"}
                          onClick={() =>
                            runMutation(
                              () =>
                                requestRecruitV2GameAccount({
                                  candidateId: detail.id,
                                  game: accGame,
                                  platform: accPlatform,
                                  requirement: accReq || null,
                                  requestNote: accReqNote || null,
                                }),
                              "游戏账号申请已提交（24h 倒计时已开始）",
                            )
                          }
                          className="rounded-md bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                        >
                          {detail.gameAccountStatus === "not_requested"
                            ? "提交游戏账号申请"
                            : "更新申请信息"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 账号发放回填 */}
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-800">
                        2. 游戏账号发放（24h 内完成）
                      </h3>
                      {detail.gameAccountIssuedInfo && (
                        <button
                          type="button"
                          onClick={() => copyText("gameacc", detail.gameAccountIssuedInfo ?? "")}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:text-primary"
                        >
                          {copiedKey === "gameacc" ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" /> 已复制
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> 复制账号信息
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {detail.gameAccountIssuedAt && (
                      <p className="text-xs text-emerald-700">
                        已发放：{detail.gameAccountIssuedByName ?? "-"} ·{" "}
                        {formatDateTime(detail.gameAccountIssuedAt)}
                      </p>
                    )}
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">发放的游戏账号 / UID / 区服信息 *</span>
                      <textarea
                        rows={2}
                        disabled={!capabilities.canIssueGameAccount}
                        value={accIssuedInfo}
                        onChange={(e) => setAccIssuedInfo(e.target.value)}
                        placeholder="填写游戏账号、UID、初始密码或领取方式"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">发放备注</span>
                      <input
                        disabled={!capabilities.canIssueGameAccount}
                        value={accIssueNote}
                        onChange={(e) => setAccIssueNote(e.target.value)}
                        placeholder="选填"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                      />
                    </label>
                    {capabilities.canIssueGameAccount && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              () =>
                                issueRecruitV2GameAccount({
                                  candidateId: detail.id,
                                  issuedInfo: accIssuedInfo,
                                  issueNote: accIssueNote || null,
                                }),
                              "游戏账号已发放，进入待正式开播阶段",
                            )
                          }
                          className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          确认已发放游戏账号
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 6: 正式开播 & 7天 / 14天复评 */}
              {tab === "live" && (
                <div className="space-y-5">
                  {/* 正式开播日期 */}
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-primary" />
                        <h3 className="text-sm font-semibold text-slate-800">正式开播日期</h3>
                      </div>
                      {detail.firstLiveDate && (
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                            7天复评日：{detail.review7dDueDate}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                            14天复评日：{detail.review14dDueDate}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        disabled={!capabilities.canLiveReview}
                        value={firstLiveDate}
                        onChange={(e) => setFirstLiveDate(e.target.value)}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      {capabilities.canLiveReview && (
                        <button
                          type="button"
                          disabled={busy || !firstLiveDate}
                          onClick={() =>
                            runMutation(
                              () =>
                                recordRecruitV2FirstLive({
                                  candidateId: detail.id,
                                  firstLiveDate,
                                }),
                              "已登记正式开播日期并自动生成 7/14 天复评节点",
                            )
                          }
                          className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                        >
                          保存开播日期
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 7天复评 */}
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-800">正式开播 7 天复评</h3>
                      <div className="flex items-center gap-2 text-xs">
                        {due7 && due7.level !== "none" && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-medium ${
                              due7.level === "overdue"
                                ? "bg-red-100 text-red-700"
                                : due7.level === "due_soon"
                                  ? "bg-amber-100 text-amber-800"
                                  : due7.level === "completed"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {due7.label}
                          </span>
                        )}
                        <span className="text-slate-500">
                          结论：{RECRUIT_V2_REVIEW_7D_LABEL[detail.review7dStatus]}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">7天复评结论</span>
                        <select
                          disabled={!capabilities.canLiveReview}
                          value={r7Status}
                          onChange={(e) => setR7Status(e.target.value as RecruitV2Review7dStatus)}
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="passed">通过（继续观察至14天）</option>
                          <option value="needs_coaching">重点辅导（继续观察）</option>
                          <option value="eliminated">淘汰终止</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">前7天开播天数</span>
                        <input
                          type="number"
                          min={0}
                          max={7}
                          disabled={!capabilities.canLiveReview}
                          value={r7Days}
                          onChange={(e) => setR7Days(e.target.value)}
                          placeholder="如：6"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">日均时长 / 流水简记</span>
                        <input
                          disabled={!capabilities.canLiveReview}
                          value={r7Hours}
                          onChange={(e) => setR7Hours(e.target.value)}
                          placeholder="如：4.5h / 留存良好"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">7天表现总结 *</span>
                      <textarea
                        rows={2}
                        disabled={!capabilities.canLiveReview}
                        value={r7Summary}
                        onChange={(e) => setR7Summary(e.target.value)}
                        placeholder="总结前7天出勤、话术互动、流量/转化表现"
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">下周优化/辅导措施（选填）</span>
                      <input
                        disabled={!capabilities.canLiveReview}
                        value={r7Plan}
                        onChange={(e) => setR7Plan(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    {capabilities.canLiveReview && (
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          {detail.review7dReviewedAt
                            ? `上次提交：${detail.review7dReviewerName ?? "-"} · ${formatDateTime(detail.review7dReviewedAt)}`
                            : ""}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              () =>
                                submitRecruitV2Review7d({
                                  candidateId: detail.id,
                                  status: r7Status,
                                  liveDays: r7Days.trim() ? Number(r7Days) : null,
                                  avgHours: r7Hours || null,
                                  summary: r7Summary,
                                  actionPlan: r7Plan || null,
                                }),
                              "7 天复评已保存",
                            )
                          }
                          className="rounded-md bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
                        >
                          保存 7 天复评
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 14天复评 */}
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-800">正式开播 14 天复评</h3>
                      <div className="flex items-center gap-2 text-xs">
                        {due14 && due14.level !== "none" && (
                          <span
                            className={`rounded-full px-2 py-0.5 font-medium ${
                              due14.level === "overdue"
                                ? "bg-red-100 text-red-700"
                                : due14.level === "due_soon"
                                  ? "bg-amber-100 text-amber-800"
                                  : due14.level === "completed"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {due14.label}
                          </span>
                        )}
                        <span className="text-slate-500">
                          结论：{RECRUIT_V2_REVIEW_14D_LABEL[detail.review14dStatus]}
                          {detail.review14dGrade ? `（${detail.review14dGrade}级）` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">14天最终结论</span>
                        <select
                          disabled={!capabilities.canLiveReview}
                          value={r14Status}
                          onChange={(e) => setR14Status(e.target.value as RecruitV2Review14dStatus)}
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="passed">正式通过（转正结案）</option>
                          <option value="extended">延长观察</option>
                          <option value="eliminated">淘汰终止</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">综合定级</span>
                        <select
                          disabled={!capabilities.canLiveReview}
                          value={r14Grade}
                          onChange={(e) => setR14Grade(e.target.value as RecruitV2Grade | "")}
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">不限</option>
                          <option value="A">A 级</option>
                          <option value="B">B 级</option>
                          <option value="C">C 级</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">14天开播天数</span>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          disabled={!capabilities.canLiveReview}
                          value={r14Days}
                          onChange={(e) => setR14Days(e.target.value)}
                          placeholder="如：12"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="text-slate-600">日均时长 / 产出</span>
                        <input
                          disabled={!capabilities.canLiveReview}
                          value={r14Hours}
                          onChange={(e) => setR14Hours(e.target.value)}
                          placeholder="如：5h / 达标"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                    </div>
                    {r14Status === "extended" && (
                      <label className="block space-y-1 text-xs">
                        <span className="text-slate-600">延长后下次复评日期（选填）</span>
                        <input
                          type="date"
                          value={r14NextDate}
                          onChange={(e) => setR14NextDate(e.target.value)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                    )}
                    <label className="block space-y-1 text-xs">
                      <span className="text-slate-600">14天综合复评总结 *</span>
                      <textarea
                        rows={2}
                        disabled={!capabilities.canLiveReview}
                        value={r14Summary}
                        onChange={(e) => setR14Summary(e.target.value)}
                        placeholder="综合评估稳定度、变现潜力与是否转正"
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </label>
                    {capabilities.canLiveReview && (
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">
                          {detail.review14dReviewedAt
                            ? `上次提交：${detail.review14dReviewerName ?? "-"} · ${formatDateTime(detail.review14dReviewedAt)}`
                            : ""}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runMutation(
                              () =>
                                submitRecruitV2Review14d({
                                  candidateId: detail.id,
                                  status: r14Status,
                                  liveDays: r14Days.trim() ? Number(r14Days) : null,
                                  avgHours: r14Hours || null,
                                  grade: r14Grade || null,
                                  summary: r14Summary,
                                  nextReviewDate: r14NextDate || null,
                                }),
                              "14 天复评已保存",
                            )
                          }
                          className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          保存 14 天复评
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 7: 操作日志（竖向时间轴） */}
              {tab === "events" && (
                <div className="rounded-xl border border-slate-200/80 bg-white p-5">
                  <h3 className="mb-4 text-sm font-semibold text-slate-800">
                    全流程操作记录（{detail.events.length}）
                  </h3>
                  <div className="relative space-y-4 pl-5 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-px before:bg-slate-200">
                    {detail.events.map((ev, idx) => (
                      <div
                        key={ev.id}
                        className="relative flex items-start justify-between gap-3 text-xs"
                      >
                        <span
                          className={`absolute top-1.5 -left-5 h-3.5 w-3.5 rounded-full border-2 border-white shadow-2xs ${
                            idx === 0 ? "bg-blue-600 ring-2 ring-blue-100" : "bg-slate-300"
                          }`}
                        />
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-800">{ev.summary}</div>
                          <div className="text-[11px] text-slate-400">
                            操作人：{ev.actorName ?? "系统"}
                            {ev.fromStatus && ev.toStatus && ev.fromStatus !== ev.toStatus
                              ? ` · 状态：${RECRUIT_V2_STATUS_LABEL[ev.fromStatus as RecruitV2Status] ?? ev.fromStatus} → ${RECRUIT_V2_STATUS_LABEL[ev.toStatus as RecruitV2Status] ?? ev.toStatus}`
                              : ""}
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-slate-50 px-2 py-0.5 text-[11px] text-slate-400">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
