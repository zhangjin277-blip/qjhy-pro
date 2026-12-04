import "server-only";

import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  dingtalk_user,
  live_anchor,
  recruit_v2_candidate,
  recruit_v2_claim_application,
  recruit_v2_event,
  recruit_v2_training_check,
  recruit_v2_training_course,
  recruit_v2_trial_video,
  user_position_override,
} from "@/db/schema";

import {
  findVisibleRecruitV2Candidate,
  recruitV2ScopeCondition,
  resolveRecruitV2Access,
} from "./authz";
import type {
  RecruitV2BoardData,
  RecruitV2CandidateDetail,
  RecruitV2ClaimApplicationView,
  RecruitV2EventView,
  RecruitV2ListRow,
  RecruitV2TrainingCheckView,
  RecruitV2TrainingCourseView,
  RecruitV2TrialVideoView,
} from "./types";

export { resolveRecruitV2Access } from "./authz";
export { findVisibleRecruitV2VideoByPath } from "./authz";

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function resolveUserName(userId: string | null, names: Map<string, string>): string | null {
  if (!userId) return null;
  if (userId === "emergency-admin") return "应急管理员";
  if (userId === "system") return "系统";
  return names.get(userId) ?? userId;
}

async function loadUserNameMap(
  userIds: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      userIds.filter(
        (id): id is string => Boolean(id) && id !== "emergency-admin" && id !== "system",
      ),
    ),
  ];
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ userId: dingtalk_user.user_id, name: dingtalk_user.name })
    .from(dingtalk_user)
    .where(inArray(dingtalk_user.user_id, ids));
  return new Map(rows.map((r) => [r.userId, r.name]));
}

export async function listRecruitV2TrainingCourses(): Promise<RecruitV2TrainingCourseView[]> {
  const rows = await db
    .select()
    .from(recruit_v2_training_course)
    .orderBy(
      asc(recruit_v2_training_course.sort_order),
      asc(recruit_v2_training_course.created_at),
    );
  return rows.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    description: c.description,
    resourceUrl: c.resource_url,
    isRequired: c.is_required,
    isActive: c.is_active,
    sortOrder: c.sort_order,
    createdAt: c.created_at.toISOString(),
  }));
}

export async function listRecruitV2Board(): Promise<RecruitV2BoardData> {
  const access = await resolveRecruitV2Access();
  const scopeCondition = await recruitV2ScopeCondition(access);

  const [candidates, courses, staff] = await Promise.all([
    db
      .select()
      .from(recruit_v2_candidate)
      .where(scopeCondition)
      .orderBy(desc(recruit_v2_candidate.updated_at)),
    listRecruitV2TrainingCourses(),
    db
      .select({ userId: dingtalk_user.user_id, name: dingtalk_user.name })
      .from(dingtalk_user)
      .leftJoin(live_anchor, eq(live_anchor.dingtalk_user_id, dingtalk_user.user_id))
      .leftJoin(user_position_override, eq(user_position_override.user_id, dingtalk_user.user_id))
      .where(
        and(
          eq(dingtalk_user.active, true),
          or(isNull(live_anchor.dingtalk_user_id), eq(user_position_override.position, "运营")),
        ),
      )
      .orderBy(asc(dingtalk_user.name)),
  ]);

  const candidateIds = candidates.map((c) => c.id);
  const activeRequiredCourseIds = new Set(
    courses.filter((c) => c.isActive && c.isRequired).map((c) => c.id),
  );
  const trainingRequiredCount = activeRequiredCourseIds.size;

  const [videoCounts, claimRows, trainingCheckRows, names] = await Promise.all([
    candidateIds.length > 0
      ? db
          .select({
            candidateId: recruit_v2_trial_video.candidate_id,
            count: sql<number>`count(*)::int`,
          })
          .from(recruit_v2_trial_video)
          .where(inArray(recruit_v2_trial_video.candidate_id, candidateIds))
          .groupBy(recruit_v2_trial_video.candidate_id)
      : Promise.resolve([]),
    candidateIds.length > 0
      ? db
          .select({
            candidateId: recruit_v2_claim_application.candidate_id,
            applicantUserId: recruit_v2_claim_application.applicant_user_id,
            status: recruit_v2_claim_application.status,
          })
          .from(recruit_v2_claim_application)
          .where(inArray(recruit_v2_claim_application.candidate_id, candidateIds))
      : Promise.resolve([]),
    candidateIds.length > 0
      ? db
          .select({
            candidateId: recruit_v2_training_check.candidate_id,
            courseId: recruit_v2_training_check.course_id,
            completed: recruit_v2_training_check.completed,
          })
          .from(recruit_v2_training_check)
          .where(
            and(
              inArray(recruit_v2_training_check.candidate_id, candidateIds),
              eq(recruit_v2_training_check.completed, true),
            ),
          )
      : Promise.resolve([]),
    loadUserNameMap(candidates.flatMap((c) => [c.recruiter_user_id, c.operator_user_id])),
  ]);

  const videoCountMap = new Map(videoCounts.map((v) => [v.candidateId, Number(v.count ?? 0)]));
  const claimCountMap = new Map<string, number>();
  const myClaimSet = new Set<string>();
  for (const claim of claimRows) {
    if (claim.status === "pending" || claim.status === "selected") {
      claimCountMap.set(claim.candidateId, (claimCountMap.get(claim.candidateId) ?? 0) + 1);
      if (claim.applicantUserId === access.actorUserId) {
        myClaimSet.add(claim.candidateId);
      }
    }
  }

  const trainingCompletedMap = new Map<string, number>();
  for (const check of trainingCheckRows) {
    if (activeRequiredCourseIds.has(check.courseId)) {
      trainingCompletedMap.set(
        check.candidateId,
        (trainingCompletedMap.get(check.candidateId) ?? 0) + 1,
      );
    }
  }

  const rows: RecruitV2ListRow[] = candidates.map((row) => ({
    id: row.id,
    anchorName: row.anchor_name,
    wechatId: row.wechat_id,
    phone: row.phone,
    gender: row.gender,
    platform: row.platform,
    gameProduct: row.game_product,
    sourceChannel: row.source_channel,
    recruiterUserId: row.recruiter_user_id,
    recruiterName: resolveUserName(row.recruiter_user_id, names) ?? "未知商务",
    operatorUserId: row.operator_user_id,
    operatorName: resolveUserName(row.operator_user_id, names),
    status: row.status,
    trialVideoCount: videoCountMap.get(row.id) ?? 0,
    videoReviewStatus: row.video_review_status,
    guildStatus: row.guild_status,
    claimApplicationCount: claimCountMap.get(row.id) ?? 0,
    myClaimApplied: myClaimSet.has(row.id),
    trainingCompletedCount: trainingCompletedMap.get(row.id) ?? 0,
    trainingRequiredCount,
    examStatus: row.exam_status,
    examPassedAt: iso(row.exam_passed_at),
    gameAccountStatus: row.game_account_status,
    gameAccountRequestedAt: iso(row.game_account_requested_at),
    gameAccountDeadlineAt: iso(row.game_account_deadline_at),
    gameAccountIssuedAt: iso(row.game_account_issued_at),
    firstLiveDate: row.first_live_date,
    review7dDueDate: row.review_7d_due_date,
    review7dStatus: row.review_7d_status,
    review14dDueDate: row.review_14d_due_date,
    review14dStatus: row.review_14d_status,
    review14dGrade: row.review_14d_grade,
    updatedAt: row.updated_at.toISOString(),
    createdAt: row.created_at.toISOString(),
  }));

  return {
    rows,
    courses,
    staff,
    capabilities: {
      actorUserId: access.actorUserId,
      canCreateCandidate: access.canCreateCandidate,
      canReviewVideo: access.canReviewVideo,
      canApplyClaim: access.canApplyClaim,
      canAssignClaim: access.canAssignClaim,
      canManageTraining: access.canManageTraining,
      canConfigCourse: access.canConfigCourse,
      canRequestGameAccount: access.canRequestGameAccount,
      canIssueGameAccount: access.canIssueGameAccount,
      canLiveReview: access.canLiveReview,
      canTerminate: access.canTerminate,
    },
  };
}

export async function getRecruitV2CandidateDetail(id: string): Promise<RecruitV2CandidateDetail> {
  const access = await resolveRecruitV2Access();
  const row = await findVisibleRecruitV2Candidate(id, access);

  const [videos, claims, courses, checks, events] = await Promise.all([
    db
      .select()
      .from(recruit_v2_trial_video)
      .where(eq(recruit_v2_trial_video.candidate_id, id))
      .orderBy(desc(recruit_v2_trial_video.version)),
    db
      .select()
      .from(recruit_v2_claim_application)
      .where(eq(recruit_v2_claim_application.candidate_id, id))
      .orderBy(asc(recruit_v2_claim_application.created_at)),
    listRecruitV2TrainingCourses(),
    db
      .select()
      .from(recruit_v2_training_check)
      .where(eq(recruit_v2_training_check.candidate_id, id)),
    db
      .select()
      .from(recruit_v2_event)
      .where(eq(recruit_v2_event.candidate_id, id))
      .orderBy(desc(recruit_v2_event.created_at)),
  ]);

  const names = await loadUserNameMap([
    row.recruiter_user_id,
    row.video_reviewer_user_id,
    row.operator_user_id,
    row.assigned_by_user_id,
    row.exam_confirmed_by_user_id,
    row.game_account_requested_by_user_id,
    row.game_account_issued_by_user_id,
    row.review_7d_reviewer_user_id,
    row.review_14d_reviewer_user_id,
    ...videos.map((v) => v.uploaded_by_user_id),
    ...claims.flatMap((c) => [c.applicant_user_id, c.decided_by_user_id]),
    ...checks.map((ch) => ch.checked_by_user_id),
    ...events.map((e) => e.actor_user_id),
  ]);

  const checkMap = new Map(checks.map((ch) => [ch.course_id, ch]));
  const trainingChecks: RecruitV2TrainingCheckView[] = [];
  for (const course of courses) {
    const check = checkMap.get(course.id);
    if (!course.isActive && !check) continue;
    trainingChecks.push({
      courseId: course.id,
      title: check?.course_title_snapshot || course.title,
      category: course.category,
      description: course.description,
      resourceUrl: course.resourceUrl,
      isRequired: course.isRequired,
      isActive: course.isActive,
      completed: check?.completed ?? false,
      checkedByName: resolveUserName(check?.checked_by_user_id ?? null, names),
      checkedAt: iso(check?.checked_at ?? null),
      note: check?.note ?? null,
    });
  }

  const activeRequired = trainingChecks.filter((c) => c.isActive && c.isRequired);
  const trainingCompletedCount = activeRequired.filter((c) => c.completed).length;
  const activeClaims = claims.filter((c) => c.status === "pending" || c.status === "selected");

  const trialVideoViews: RecruitV2TrialVideoView[] = videos.map((v) => ({
    id: v.id,
    version: v.version,
    sourceType: v.source_type,
    storagePath: v.storage_path,
    externalUrl: v.external_url,
    fileName: v.file_name,
    fileSize: v.file_size,
    mimeType: v.mime_type,
    note: v.note,
    uploadedByUserId: v.uploaded_by_user_id,
    uploadedByName: resolveUserName(v.uploaded_by_user_id, names) ?? "未知用户",
    createdAt: v.created_at.toISOString(),
  }));

  const claimViews: RecruitV2ClaimApplicationView[] = claims.map((c) => ({
    id: c.id,
    applicantUserId: c.applicant_user_id,
    applicantName: resolveUserName(c.applicant_user_id, names) ?? "未知运营",
    planContent: c.plan_content,
    schedulePlan: c.schedule_plan,
    expectedGoal: c.expected_goal,
    status: c.status,
    decisionNote: c.decision_note,
    decidedByName: resolveUserName(c.decided_by_user_id, names),
    decidedAt: iso(c.decided_at),
    createdAt: c.created_at.toISOString(),
    updatedAt: c.updated_at.toISOString(),
  }));

  const eventViews: RecruitV2EventView[] = events.map((e) => ({
    id: e.id,
    actorName: resolveUserName(e.actor_user_id, names),
    eventType: e.event_type,
    fromStatus: e.from_status,
    toStatus: e.to_status,
    summary: e.summary,
    payload: e.payload,
    createdAt: e.created_at.toISOString(),
  }));

  return {
    id: row.id,
    anchorName: row.anchor_name,
    wechatId: row.wechat_id,
    phone: row.phone,
    gender: row.gender,
    platform: row.platform,
    gameProduct: row.game_product,
    sourceChannel: row.source_channel,
    businessNote: row.business_note,
    recruiterUserId: row.recruiter_user_id,
    recruiterName: resolveUserName(row.recruiter_user_id, names) ?? "未知商务",
    operatorUserId: row.operator_user_id,
    operatorName: resolveUserName(row.operator_user_id, names),
    status: row.status,
    trialVideoCount: trialVideoViews.length,
    videoReviewStatus: row.video_review_status,
    videoReviewerName: resolveUserName(row.video_reviewer_user_id, names),
    videoReviewedAt: iso(row.video_reviewed_at),
    videoReviewNote: row.video_review_note,
    guildName: row.guild_name,
    guildJoinInfo: row.guild_join_info,
    guildContact: row.guild_contact,
    guildDouyinId: row.guild_douyin_id,
    guildRealName: row.guild_real_name,
    guildRealPhone: row.guild_real_phone,
    guildPolicyNote: row.guild_policy_note,
    guildStatus: row.guild_status,
    guildJoinedAt: iso(row.guild_joined_at),
    claimApplicationCount: activeClaims.length,
    myClaimApplied: activeClaims.some((c) => c.applicant_user_id === access.actorUserId),
    assignedByName: resolveUserName(row.assigned_by_user_id, names),
    assignedAt: iso(row.assigned_at),
    assignNote: row.assign_note,
    trainingCompletedCount,
    trainingRequiredCount: activeRequired.length,
    examStatus: row.exam_status,
    examScore: row.exam_score,
    examNote: row.exam_note,
    examConfirmedByName: resolveUserName(row.exam_confirmed_by_user_id, names),
    examPassedAt: iso(row.exam_passed_at),
    gameAccountStatus: row.game_account_status,
    gameAccountGame: row.game_account_game,
    gameAccountPlatform: row.game_account_platform,
    gameAccountRequirement: row.game_account_requirement,
    gameAccountRequestNote: row.game_account_request_note,
    gameAccountRequestedByName: resolveUserName(row.game_account_requested_by_user_id, names),
    gameAccountRequestedAt: iso(row.game_account_requested_at),
    gameAccountDeadlineAt: iso(row.game_account_deadline_at),
    gameAccountIssuedInfo: row.game_account_issued_info,
    gameAccountIssueNote: row.game_account_issue_note,
    gameAccountIssuedByName: resolveUserName(row.game_account_issued_by_user_id, names),
    gameAccountIssuedAt: iso(row.game_account_issued_at),
    firstLiveDate: row.first_live_date,
    review7dDueDate: row.review_7d_due_date,
    review7dStatus: row.review_7d_status,
    review7dLiveDays: row.review_7d_live_days,
    review7dAvgHours: row.review_7d_avg_hours,
    review7dSummary: row.review_7d_summary,
    review7dActionPlan: row.review_7d_action_plan,
    review7dReviewerName: resolveUserName(row.review_7d_reviewer_user_id, names),
    review7dReviewedAt: iso(row.review_7d_reviewed_at),
    review14dDueDate: row.review_14d_due_date,
    review14dStatus: row.review_14d_status,
    review14dLiveDays: row.review_14d_live_days,
    review14dAvgHours: row.review_14d_avg_hours,
    review14dSummary: row.review_14d_summary,
    review14dGrade: row.review_14d_grade,
    review14dReviewerName: resolveUserName(row.review_14d_reviewer_user_id, names),
    review14dReviewedAt: iso(row.review_14d_reviewed_at),
    closedReason: row.closed_reason,
    closedAt: iso(row.closed_at),
    updatedAt: row.updated_at.toISOString(),
    createdAt: row.created_at.toISOString(),
    trialVideos: trialVideoViews,
    claimApplications: claimViews,
    trainingChecks,
    events: eventViews,
  };
}
