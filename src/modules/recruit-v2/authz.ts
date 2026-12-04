import "server-only";

import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/db/client";
import { dingtalk_user, recruit_v2_candidate, recruit_v2_trial_video } from "@/db/schema";
import { getCurrentDingtalkUser } from "@/lib/auth/page-auth";
import { AppError } from "@/lib/errors";
import {
  buildScopeWhereClause,
  getManagedDeptIds,
  resolvePermission,
} from "@/modules/permissions/server";

import type { RecruitV2Capabilities } from "./types";

export interface RecruitV2Access extends RecruitV2Capabilities {
  isEmergency: boolean;
  scope: "none" | "self" | "team" | "all";
  delegatedUserIds: string[] | null;
  managedDeptIds: string[];
}

export async function resolveRecruitV2Access(): Promise<RecruitV2Access> {
  const identity = await getCurrentDingtalkUser();
  if (identity.kind === "unauth") throw new AppError("AUTH_NOT_LOGGED_IN", "未登录", 401);
  if (identity.kind === "user_not_synced") {
    throw new AppError("AUTH_USER_NOT_SYNCED", "当前钉钉账号未同步", 403);
  }
  if (identity.isEmergency) {
    return {
      actorUserId: identity.dingtalkUserId,
      isEmergency: true,
      scope: "all",
      delegatedUserIds: null,
      managedDeptIds: [],
      canCreateCandidate: true,
      canReviewVideo: true,
      canApplyClaim: true,
      canAssignClaim: true,
      canManageTraining: true,
      canConfigCourse: true,
      canRequestGameAccount: true,
      canIssueGameAccount: true,
      canLiveReview: true,
      canTerminate: true,
    };
  }

  const permission = await resolvePermission(identity.dingtalkUserId, "recruit_v2");
  if (permission.scope === "none" && permission.points.size === 0) {
    throw new AppError("AUTH_FORBIDDEN", "暂无新版商务招募板块权限", 403);
  }
  const managedDeptIds =
    permission.scope === "team" ? await getManagedDeptIds(identity.dingtalkUserId) : [];

  return {
    actorUserId: identity.dingtalkUserId,
    isEmergency: false,
    scope: permission.scope,
    delegatedUserIds: permission.delegatedUserIds ?? null,
    managedDeptIds,
    canCreateCandidate: permission.points.has("candidate_create"),
    canReviewVideo: permission.points.has("video_review"),
    canApplyClaim: permission.points.has("claim_apply"),
    canAssignClaim: permission.points.has("claim_assign"),
    canManageTraining: permission.points.has("training_manage"),
    canConfigCourse: permission.points.has("course_config"),
    canRequestGameAccount: permission.points.has("game_account_request"),
    canIssueGameAccount: permission.points.has("game_account_issue"),
    canLiveReview: permission.points.has("live_review"),
    canTerminate: permission.points.has("candidate_terminate"),
  };
}

async function teamMemberIds(deptIds: string[]): Promise<string[]> {
  if (deptIds.length === 0) return [];
  const users = await db
    .select({ userId: dingtalk_user.user_id, deptIds: dingtalk_user.dept_ids })
    .from(dingtalk_user)
    .where(eq(dingtalk_user.active, true));
  const allowed = new Set(deptIds);
  return users
    .filter((user) => user.deptIds.some((deptId) => allowed.has(deptId)))
    .map((user) => user.userId);
}

export async function recruitV2ScopeCondition(access: RecruitV2Access): Promise<SQL | undefined> {
  const delegated = access.delegatedUserIds;
  if (delegated && delegated.length > 0) {
    const conds = [
      inArray(recruit_v2_candidate.recruiter_user_id, delegated),
      inArray(recruit_v2_candidate.operator_user_id, delegated),
    ];
    if (access.canApplyClaim) {
      conds.push(eq(recruit_v2_candidate.status, "open_for_claim"));
    }
    return or(...conds);
  }

  const clause = buildScopeWhereClause(access.scope, access.actorUserId, access.managedDeptIds);
  if (clause.kind === "none") return undefined;
  if (clause.kind === "reject") return sql`false`;
  if (clause.kind === "self") {
    const conds = [
      eq(recruit_v2_candidate.recruiter_user_id, clause.userId),
      eq(recruit_v2_candidate.operator_user_id, clause.userId),
    ];
    if (access.canApplyClaim) {
      conds.push(eq(recruit_v2_candidate.status, "open_for_claim"));
    }
    if (access.canIssueGameAccount) {
      conds.push(eq(recruit_v2_candidate.status, "pending_game_account"));
    }
    return or(...conds);
  }
  const members = await teamMemberIds(clause.deptIds);
  if (members.length === 0) {
    return access.canApplyClaim ? eq(recruit_v2_candidate.status, "open_for_claim") : sql`false`;
  }
  const conds = [
    inArray(recruit_v2_candidate.recruiter_user_id, members),
    inArray(recruit_v2_candidate.operator_user_id, members),
  ];
  if (access.canApplyClaim) {
    conds.push(eq(recruit_v2_candidate.status, "open_for_claim"));
  }
  return or(...conds);
}

export async function findVisibleRecruitV2Candidate(id: string, access: RecruitV2Access) {
  const scopeCondition = await recruitV2ScopeCondition(access);
  const [candidate] = await db
    .select()
    .from(recruit_v2_candidate)
    .where(
      scopeCondition
        ? and(eq(recruit_v2_candidate.id, id), scopeCondition)
        : eq(recruit_v2_candidate.id, id),
    );
  if (!candidate) {
    throw new AppError("RECRUIT_V2_NOT_FOUND", "候选人不存在或无权查看", 404);
  }
  return candidate;
}

export async function findVisibleRecruitV2VideoByPath(path: string, access: RecruitV2Access) {
  const [video] = await db
    .select({ candidateId: recruit_v2_trial_video.candidate_id })
    .from(recruit_v2_trial_video)
    .where(eq(recruit_v2_trial_video.storage_path, path))
    .limit(1);
  if (!video) return null;
  await findVisibleRecruitV2Candidate(video.candidateId, access);
  return video;
}
