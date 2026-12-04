"use server";

import { and, desc, eq, ne, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import {
  recruit_v2_candidate,
  recruit_v2_claim_application,
  recruit_v2_event,
  recruit_v2_training_check,
  recruit_v2_training_course,
  recruit_v2_trial_video,
} from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import { AppError } from "@/lib/errors";

import { findVisibleRecruitV2Candidate, resolveRecruitV2Access } from "./authz";
import {
  AddRecruitV2TrialVideoInput,
  AssignRecruitV2OperatorInput,
  ConfirmRecruitV2ExamInput,
  ConfirmRecruitV2GuildJoinedInput,
  DeleteRecruitV2TrainingCourseInput,
  EmptyRecruitV2Input,
  IssueRecruitV2GameAccountInput,
  ReactivateRecruitV2CandidateInput,
  RecordRecruitV2FirstLiveInput,
  RecruitV2IdInput,
  RequestRecruitV2GameAccountInput,
  SaveRecruitV2CandidateInput,
  SaveRecruitV2TrainingCourseInput,
  SubmitRecruitV2ClaimInput,
  SubmitRecruitV2Review14dInput,
  SubmitRecruitV2Review7dInput,
  SubmitRecruitV2VideoReviewInput,
  TerminateRecruitV2CandidateInput,
  ToggleRecruitV2TrainingCheckInput,
  UpdateRecruitV2GuildInfoInput,
  WithdrawRecruitV2ClaimInput,
} from "./schema";
import {
  getRecruitV2CandidateDetail,
  listRecruitV2Board,
  listRecruitV2TrainingCourses,
} from "./server";
import type {
  RecruitV2BoardData,
  RecruitV2CandidateDetail,
  RecruitV2DuplicateMatch,
  RecruitV2Status,
  RecruitV2TrainingCourseView,
} from "./types";
import { addDaysToDateString } from "./workflow";

export type RecruitV2ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; duplicates?: RecruitV2DuplicateMatch[] };

function requirePoint(allowed: boolean, message: string): void {
  if (!allowed) throw new AppError("AUTH_FORBIDDEN", message, 403);
}

function requireRecruitV2StoragePath(path: string | null): void {
  if (path && !path.startsWith("/uploads/recruit-v2/trial-videos/")) {
    throw new AppError("VALIDATION_ERROR", "试播视频路径无效", 400);
  }
}

async function runAction<T extends object = object>(
  label: string,
  fn: () => Promise<RecruitV2ActionResult<NoInfer<T>>>,
): Promise<RecruitV2ActionResult<T>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? "请检查表单填写内容" };
    }
    if (error instanceof AppError) {
      return { ok: false, error: error.message };
    }
    console.error(`[新版商务招募] ${label} 失败`, error);
    return { ok: false, error: "操作失败，请稍后重试" };
  }
}

export async function getRecruitV2BoardAction(input?: unknown): Promise<RecruitV2BoardData> {
  EmptyRecruitV2Input.parse(input);
  return listRecruitV2Board();
}

export async function getRecruitV2CandidateDetailAction(
  input: unknown,
): Promise<RecruitV2CandidateDetail> {
  const { id } = RecruitV2IdInput.parse(input);
  return getRecruitV2CandidateDetail(id);
}

export async function saveRecruitV2Candidate(
  input: unknown,
): Promise<RecruitV2ActionResult<{ id: string }>> {
  return runAction("保存主播档案", async () => {
    const data = SaveRecruitV2CandidateInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canCreateCandidate, "无商务建档/编辑权限");

    const now = new Date();
    if (!data.id && !data.forceCreateOnDuplicate) {
      const duplicates = await db
        .select({
          id: recruit_v2_candidate.id,
          anchorName: recruit_v2_candidate.anchor_name,
          wechatId: recruit_v2_candidate.wechat_id,
          phone: recruit_v2_candidate.phone,
          status: recruit_v2_candidate.status,
        })
        .from(recruit_v2_candidate)
        .where(
          or(
            eq(recruit_v2_candidate.phone, data.phone),
            eq(recruit_v2_candidate.wechat_id, data.wechatId),
          ),
        )
        .limit(5);
      if (duplicates.length > 0) {
        return {
          ok: false,
          error: "检测到相同手机号或微信号的已有记录，请确认是否仍需新建",
          duplicates,
        };
      }
    }

    if (data.id) {
      const candidateId = data.id;
      const before = await findVisibleRecruitV2Candidate(candidateId, access);
      await db.transaction(async (tx) => {
        await tx
          .update(recruit_v2_candidate)
          .set({
            anchor_name: data.anchorName,
            wechat_id: data.wechatId,
            phone: data.phone,
            gender: data.gender,
            platform: data.platform,
            game_product: data.gameProduct,
            source_channel: data.sourceChannel,
            business_note: data.businessNote,
            updated_at: now,
          })
          .where(eq(recruit_v2_candidate.id, candidateId));
        await tx.insert(recruit_v2_event).values({
          candidate_id: candidateId,
          actor_user_id: access.actorUserId,
          event_type: "candidate_updated",
          from_status: before.status,
          to_status: before.status,
          summary: `更新主播基础信息（${data.anchorName}）`,
          payload: { phone: data.phone, wechatId: data.wechatId },
        });
      });
      await writeAuditLog({
        user_id: access.actorUserId,
        action: "recruit_v2.candidate_update",
        target_type: "recruit_v2_candidate",
        target_id: candidateId,
      });
      return { ok: true, id: candidateId };
    }

    const hasInitialVideo = Boolean(
      data.initialVideo &&
      ((data.initialVideo.sourceType === "nas" && data.initialVideo.storagePath) ||
        (data.initialVideo.sourceType === "external_url" && data.initialVideo.externalUrl)),
    );
    if (data.initialVideo?.sourceType === "nas") {
      requireRecruitV2StoragePath(data.initialVideo.storagePath ?? null);
    }
    const initialStatus: RecruitV2Status = hasInitialVideo
      ? "pending_video_review"
      : "pending_trial_video";
    const id = crypto.randomUUID();

    await db.transaction(async (tx) => {
      await tx.insert(recruit_v2_candidate).values({
        id,
        anchor_name: data.anchorName,
        wechat_id: data.wechatId,
        phone: data.phone,
        gender: data.gender,
        platform: data.platform,
        game_product: data.gameProduct,
        source_channel: data.sourceChannel,
        business_note: data.businessNote,
        recruiter_user_id: access.actorUserId,
        status: initialStatus,
        created_by_user_id: access.actorUserId,
        created_at: now,
        updated_at: now,
      });
      if (hasInitialVideo && data.initialVideo) {
        await tx.insert(recruit_v2_trial_video).values({
          id: crypto.randomUUID(),
          candidate_id: id,
          version: 1,
          source_type: data.initialVideo.sourceType,
          storage_path: data.initialVideo.storagePath ?? null,
          external_url: data.initialVideo.externalUrl ?? null,
          file_name: data.initialVideo.fileName ?? null,
          file_size: data.initialVideo.fileSize ?? null,
          mime_type: data.initialVideo.mimeType ?? null,
          note: data.initialVideo.note ?? null,
          uploaded_by_user_id: access.actorUserId,
          created_at: now,
        });
      }
      await tx.insert(recruit_v2_event).values({
        candidate_id: id,
        actor_user_id: access.actorUserId,
        event_type: "candidate_created",
        from_status: null,
        to_status: initialStatus,
        summary: hasInitialVideo
          ? `商务新建主播「${data.anchorName}」并上传第 1 版试播视频`
          : `商务新建主播「${data.anchorName}」（待上传试播视频）`,
        payload: { phone: data.phone, wechatId: data.wechatId, hasInitialVideo },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.candidate_create",
      target_type: "recruit_v2_candidate",
      target_id: id,
      after: { anchorName: data.anchorName, initialStatus },
    });
    return { ok: true, id };
  });
}

export async function addRecruitV2TrialVideo(
  input: unknown,
): Promise<RecruitV2ActionResult<{ videoId: string; version: number }>> {
  return runAction("上传试播视频", async () => {
    const data = AddRecruitV2TrialVideoInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canCreateCandidate, "无上传试播视频权限");

    if (data.sourceType === "nas" && !data.storagePath) {
      return { ok: false, error: "缺少视频文件路径" };
    }
    if (data.sourceType === "nas") requireRecruitV2StoragePath(data.storagePath ?? null);
    if (data.sourceType === "external_url" && !data.externalUrl) {
      return { ok: false, error: "请填写试播视频链接" };
    }

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const [latest] = await db
      .select({ version: recruit_v2_trial_video.version })
      .from(recruit_v2_trial_video)
      .where(eq(recruit_v2_trial_video.candidate_id, candidate.id))
      .orderBy(desc(recruit_v2_trial_video.version))
      .limit(1);
    const version = (latest?.version ?? 0) + 1;
    const videoId = crypto.randomUUID();
    const now = new Date();
    const nextStatus: RecruitV2Status =
      candidate.status === "pending_trial_video" ? "pending_video_review" : candidate.status;

    await db.transaction(async (tx) => {
      await tx.insert(recruit_v2_trial_video).values({
        id: videoId,
        candidate_id: candidate.id,
        version,
        source_type: data.sourceType,
        storage_path: data.sourceType === "nas" ? data.storagePath : null,
        external_url: data.sourceType === "external_url" ? data.externalUrl : null,
        file_name: data.fileName ?? null,
        file_size: data.fileSize ?? null,
        mime_type: data.mimeType ?? null,
        note: data.note ?? null,
        uploaded_by_user_id: access.actorUserId,
        created_at: now,
      });
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          video_review_status:
            candidate.status === "pending_trial_video" ? "pending" : candidate.video_review_status,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "trial_video_uploaded",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `上传第 ${version} 版试播视频${data.fileName ? `（${data.fileName}）` : ""}`,
        payload: { version, sourceType: data.sourceType, fileName: data.fileName },
      });
    });

    return { ok: true, videoId, version };
  });
}

export async function submitRecruitV2VideoReview(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("试播视频审核", async () => {
    const data = SubmitRecruitV2VideoReviewInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canReviewVideo, "无试播视频审核权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    if (data.decision !== "approved" && !data.reviewNote) {
      return { ok: false, error: "退回重录或淘汰时请填写审核意见/原因" };
    }

    const now = new Date();
    const nextStatus: RecruitV2Status =
      data.decision === "approved"
        ? "pending_guild_join"
        : data.decision === "revision_needed"
          ? "pending_trial_video"
          : "rejected";

    const summary =
      data.decision === "approved"
        ? `负责人审核试播通过，等待商务填写入会信息${data.reviewNote ? `（${data.reviewNote}）` : ""}`
        : data.decision === "revision_needed"
          ? `试播审核退回重录：${data.reviewNote}`
          : `试播审核未通过（淘汰）：${data.reviewNote}`;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          video_review_status: data.decision,
          video_reviewer_user_id: access.actorUserId,
          video_reviewed_at: now,
          video_review_note: data.reviewNote,
          closed_reason: data.decision === "rejected" ? data.reviewNote : candidate.closed_reason,
          closed_at: data.decision === "rejected" ? now : candidate.closed_at,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "video_reviewed",
        from_status: candidate.status,
        to_status: nextStatus,
        summary,
        payload: { decision: data.decision },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.video_review",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { decision: data.decision, nextStatus },
    });
    return { ok: true };
  });
}

export async function updateRecruitV2GuildInfo(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("提交入会信息", async () => {
    const data = UpdateRecruitV2GuildInfoInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(
      access.canCreateCandidate || access.canReviewVideo || access.canAssignClaim,
      "无填写入会信息权限（需商务或负责人权限）",
    );

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    if (candidate.video_review_status !== "approved") {
      return { ok: false, error: "需负责人审核试播通过后，再由商务填写入会信息" };
    }
    const now = new Date();
    const nextGuildStatus = candidate.guild_status === "joined" ? "joined" : "sent";

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          guild_douyin_id: data.guildDouyinId,
          guild_real_name: data.guildRealName,
          guild_real_phone: data.guildRealPhone,
          guild_policy_note: data.guildPolicyNote,
          guild_status: nextGuildStatus,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "guild_info_updated",
        from_status: candidate.status,
        to_status: candidate.status,
        summary: `商务提交入会信息（抖音号：${data.guildDouyinId}，实名人：${data.guildRealName}），待负责人拉公会确认`,
        payload: {
          guildDouyinId: data.guildDouyinId,
          guildRealName: data.guildRealName,
          guildStatus: nextGuildStatus,
        },
      });
    });
    return { ok: true };
  });
}

export async function confirmRecruitV2GuildJoined(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("负责人确认入会", async () => {
    const data = ConfirmRecruitV2GuildJoinedInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(
      access.canReviewVideo || access.canAssignClaim,
      "无拉公会确认入会权限（需负责人权限）",
    );

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    if (candidate.video_review_status !== "approved") {
      return { ok: false, error: "试播视频尚未审核通过" };
    }
    if (!candidate.guild_douyin_id || !candidate.guild_real_name || !candidate.guild_real_phone) {
      return { ok: false, error: "请先等待商务填写完整的抖音号、实名人和实名手机号" };
    }

    const now = new Date();
    const nextStatus: RecruitV2Status =
      candidate.status === "pending_guild_join" ? "open_for_claim" : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          guild_status: "joined",
          guild_joined_at: candidate.guild_joined_at ?? now,
          status: nextStatus,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "guild_joined_confirmed",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `负责人已拉公会确认入会，正式开放运营领用${data.confirmNote ? `（${data.confirmNote}）` : ""}`,
        payload: { guildDouyinId: candidate.guild_douyin_id },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.guild_join_confirm",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { nextStatus, guildDouyinId: candidate.guild_douyin_id },
    });
    return { ok: true };
  });
}

export async function submitRecruitV2ClaimApplication(
  input: unknown,
): Promise<RecruitV2ActionResult> {
  return runAction("提交运营领用申请", async () => {
    const data = SubmitRecruitV2ClaimInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canApplyClaim, "无申请领用权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    if (candidate.status !== "open_for_claim") {
      return { ok: false, error: "当前主播不在「待领用分配」阶段，无法申请领用" };
    }

    const now = new Date();
    const [existing] = await db
      .select()
      .from(recruit_v2_claim_application)
      .where(
        and(
          eq(recruit_v2_claim_application.candidate_id, candidate.id),
          eq(recruit_v2_claim_application.applicant_user_id, access.actorUserId),
        ),
      );

    await db.transaction(async (tx) => {
      if (existing) {
        await tx
          .update(recruit_v2_claim_application)
          .set({
            plan_content: data.planContent,
            schedule_plan: data.schedulePlan,
            expected_goal: data.expectedGoal,
            status: "pending",
            updated_at: now,
          })
          .where(eq(recruit_v2_claim_application.id, existing.id));
      } else {
        await tx.insert(recruit_v2_claim_application).values({
          id: crypto.randomUUID(),
          candidate_id: candidate.id,
          applicant_user_id: access.actorUserId,
          plan_content: data.planContent,
          schedule_plan: data.schedulePlan,
          expected_goal: data.expectedGoal,
          status: "pending",
          created_at: now,
          updated_at: now,
        });
      }
      await tx
        .update(recruit_v2_candidate)
        .set({ updated_at: now })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: existing ? "claim_updated" : "claim_applied",
        from_status: candidate.status,
        to_status: candidate.status,
        summary: existing ? "更新了运营领用方案规划" : "提交了运营领用申请与方案规划",
        payload: { applicantUserId: access.actorUserId },
      });
    });

    return { ok: true };
  });
}

export async function withdrawRecruitV2ClaimApplication(
  input: unknown,
): Promise<RecruitV2ActionResult> {
  return runAction("撤回领用申请", async () => {
    const data = WithdrawRecruitV2ClaimInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canApplyClaim, "无操作权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_claim_application)
        .set({ status: "withdrawn", updated_at: now })
        .where(
          and(
            eq(recruit_v2_claim_application.candidate_id, candidate.id),
            eq(recruit_v2_claim_application.applicant_user_id, access.actorUserId),
            eq(recruit_v2_claim_application.status, "pending"),
          ),
        );
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "claim_withdrawn",
        from_status: candidate.status,
        to_status: candidate.status,
        summary: "撤回了运营领用申请",
        payload: {},
      });
    });
    return { ok: true };
  });
}

export async function assignRecruitV2Operator(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("负责人分配运营", async () => {
    const data = AssignRecruitV2OperatorInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canAssignClaim, "无负责人分配/改派运营权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    const nextStatus: RecruitV2Status =
      candidate.status === "open_for_claim" ? "in_training" : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          operator_user_id: data.operatorUserId,
          assigned_by_user_id: access.actorUserId,
          assigned_at: now,
          assign_note: data.assignNote,
          status: nextStatus,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));

      if (data.claimApplicationId) {
        await tx
          .update(recruit_v2_claim_application)
          .set({
            status: "selected",
            decision_note: data.assignNote,
            decided_by_user_id: access.actorUserId,
            decided_at: now,
            updated_at: now,
          })
          .where(eq(recruit_v2_claim_application.id, data.claimApplicationId));
        await tx
          .update(recruit_v2_claim_application)
          .set({
            status: "not_selected",
            decided_by_user_id: access.actorUserId,
            decided_at: now,
            updated_at: now,
          })
          .where(
            and(
              eq(recruit_v2_claim_application.candidate_id, candidate.id),
              ne(recruit_v2_claim_application.id, data.claimApplicationId),
              eq(recruit_v2_claim_application.status, "pending"),
            ),
          );
      } else {
        await tx
          .update(recruit_v2_claim_application)
          .set({
            status: "not_selected",
            decided_by_user_id: access.actorUserId,
            decided_at: now,
            updated_at: now,
          })
          .where(
            and(
              eq(recruit_v2_claim_application.candidate_id, candidate.id),
              eq(recruit_v2_claim_application.status, "pending"),
            ),
          );
      }

      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: candidate.operator_user_id ? "operator_reassigned" : "operator_assigned",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: candidate.operator_user_id
          ? `负责人改派归属运营${data.assignNote ? `：${data.assignNote}` : ""}`
          : `负责人完成运营分配，进入培训考试阶段${data.assignNote ? `（${data.assignNote}）` : ""}`,
        payload: {
          operatorUserId: data.operatorUserId,
          claimApplicationId: data.claimApplicationId ?? null,
        },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.operator_assign",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { operatorUserId: data.operatorUserId, nextStatus },
    });
    return { ok: true };
  });
}

export async function toggleRecruitV2TrainingCheck(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("勾选培训课程", async () => {
    const data = ToggleRecruitV2TrainingCheckInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canManageTraining, "无培训课程勾选权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const [course] = await db
      .select()
      .from(recruit_v2_training_course)
      .where(eq(recruit_v2_training_course.id, data.courseId));
    if (!course) return { ok: false, error: "培训课程不存在" };

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .insert(recruit_v2_training_check)
        .values({
          candidate_id: candidate.id,
          course_id: course.id,
          course_title_snapshot: course.title,
          completed: data.completed,
          checked_by_user_id: data.completed ? access.actorUserId : null,
          checked_at: data.completed ? now : null,
          note: data.note ?? null,
        })
        .onConflictDoUpdate({
          target: [recruit_v2_training_check.candidate_id, recruit_v2_training_check.course_id],
          set: {
            course_title_snapshot: course.title,
            completed: data.completed,
            checked_by_user_id: data.completed ? access.actorUserId : null,
            checked_at: data.completed ? now : null,
            note: data.note ?? null,
          },
        });
      await tx
        .update(recruit_v2_candidate)
        .set({ updated_at: now })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "training_checked",
        from_status: candidate.status,
        to_status: candidate.status,
        summary: `${data.completed ? "勾选完成" : "取消完成"}培训课程「${course.title}」`,
        payload: { courseId: course.id, completed: data.completed },
      });
    });

    return { ok: true };
  });
}

export async function confirmRecruitV2Exam(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("确认考试结果", async () => {
    const data = ConfirmRecruitV2ExamInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canManageTraining, "无考试确认权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);

    if (data.examStatus === "passed") {
      const [activeRequired, checks] = await Promise.all([
        db
          .select({ id: recruit_v2_training_course.id, title: recruit_v2_training_course.title })
          .from(recruit_v2_training_course)
          .where(
            and(
              eq(recruit_v2_training_course.is_active, true),
              eq(recruit_v2_training_course.is_required, true),
            ),
          ),
        db
          .select({
            courseId: recruit_v2_training_check.course_id,
            completed: recruit_v2_training_check.completed,
          })
          .from(recruit_v2_training_check)
          .where(
            and(
              eq(recruit_v2_training_check.candidate_id, candidate.id),
              eq(recruit_v2_training_check.completed, true),
            ),
          ),
      ]);
      const completedSet = new Set(checks.map((c) => c.courseId));
      const missing = activeRequired.filter((c) => !completedSet.has(c.id));
      if (missing.length > 0) {
        return {
          ok: false,
          error: `尚有 ${missing.length} 门必修课程未勾选完成（如：${missing[0]?.title ?? ""}），请先完成课程勾选`,
        };
      }
    }

    const now = new Date();
    const nextStatus: RecruitV2Status =
      data.examStatus === "passed" && candidate.status === "in_training"
        ? "pending_game_account"
        : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          exam_status: data.examStatus,
          exam_score: data.examScore ?? null,
          exam_note: data.examNote,
          exam_confirmed_by_user_id: access.actorUserId,
          exam_passed_at: data.examStatus === "passed" ? (candidate.exam_passed_at ?? now) : null,
          status: nextStatus,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "exam_confirmed",
        from_status: candidate.status,
        to_status: nextStatus,
        summary:
          data.examStatus === "passed"
            ? `确认考试通过${data.examScore != null ? `（${data.examScore}分）` : ""}，可提交游戏账号申请`
            : data.examStatus === "failed"
              ? `考试未通过，待补考${data.examNote ? `（${data.examNote}）` : ""}`
              : "重置考试状态为待考试",
        payload: { examStatus: data.examStatus, examScore: data.examScore ?? null },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.exam_confirm",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { examStatus: data.examStatus, nextStatus },
    });
    return { ok: true };
  });
}

export async function saveRecruitV2TrainingCourse(
  input: unknown,
): Promise<RecruitV2ActionResult<{ courses: RecruitV2TrainingCourseView[] }>> {
  return runAction("维护培训课程", async () => {
    const data = SaveRecruitV2TrainingCourseInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canConfigCourse, "无自定义培训课程维护权限");

    const now = new Date();
    if (data.id) {
      await db
        .update(recruit_v2_training_course)
        .set({
          title: data.title,
          category: data.category,
          description: data.description,
          resource_url: data.resourceUrl,
          is_required: data.isRequired,
          is_active: data.isActive,
          sort_order: data.sortOrder,
          updated_at: now,
        })
        .where(eq(recruit_v2_training_course.id, data.id));
    } else {
      await db.insert(recruit_v2_training_course).values({
        id: crypto.randomUUID(),
        title: data.title,
        category: data.category,
        description: data.description,
        resource_url: data.resourceUrl,
        is_required: data.isRequired,
        is_active: data.isActive,
        sort_order: data.sortOrder,
        created_by_user_id: access.actorUserId,
        created_at: now,
        updated_at: now,
      });
    }
    const courses = await listRecruitV2TrainingCourses();
    return { ok: true, courses };
  });
}

export async function deleteRecruitV2TrainingCourse(
  input: unknown,
): Promise<RecruitV2ActionResult<{ courses: RecruitV2TrainingCourseView[] }>> {
  return runAction("删除培训课程", async () => {
    const { id } = DeleteRecruitV2TrainingCourseInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canConfigCourse, "无自定义培训课程维护权限");

    const [used] = await db
      .select({ id: recruit_v2_training_check.id })
      .from(recruit_v2_training_check)
      .where(eq(recruit_v2_training_check.course_id, id))
      .limit(1);
    if (used) {
      // 已被勾选过则软停用，保护历史记录
      await db
        .update(recruit_v2_training_course)
        .set({ is_active: false, updated_at: new Date() })
        .where(eq(recruit_v2_training_course.id, id));
    } else {
      await db.delete(recruit_v2_training_course).where(eq(recruit_v2_training_course.id, id));
    }
    const courses = await listRecruitV2TrainingCourses();
    return { ok: true, courses };
  });
}

export async function requestRecruitV2GameAccount(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("提交游戏账号申请", async () => {
    const data = RequestRecruitV2GameAccountInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canRequestGameAccount, "无提交游戏账号申请权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    if (candidate.exam_status !== "passed") {
      return { ok: false, error: "请先确认培训考试通过后，再提交游戏账号申请" };
    }

    const now = new Date();
    const deadlineAt = new Date(now.getTime() + 24 * 3_600_000);
    const nextStatus: RecruitV2Status =
      candidate.status === "in_training" || candidate.status === "pending_game_account"
        ? "pending_game_account"
        : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          game_account_status: "requested",
          game_account_game: data.game,
          game_account_platform: data.platform,
          game_account_requirement: data.requirement,
          game_account_request_note: data.requestNote,
          game_account_requested_by_user_id: access.actorUserId,
          game_account_requested_at: now,
          game_account_deadline_at: deadlineAt,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "game_account_requested",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `提交游戏账号申请（${data.game}），24h 发放倒计时开始`,
        payload: { game: data.game, deadlineAt: deadlineAt.toISOString() },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.game_account_request",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { game: data.game, deadlineAt: deadlineAt.toISOString() },
    });
    return { ok: true };
  });
}

export async function issueRecruitV2GameAccount(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("发放游戏账号", async () => {
    const data = IssueRecruitV2GameAccountInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canIssueGameAccount, "无发放游戏账号权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    const nextStatus: RecruitV2Status =
      candidate.status === "pending_game_account" ? "pending_first_live" : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          game_account_status: "issued",
          game_account_issued_info: data.issuedInfo,
          game_account_issue_note: data.issueNote,
          game_account_issued_by_user_id: access.actorUserId,
          game_account_issued_at: now,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "game_account_issued",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `已发放游戏账号（${data.issuedInfo}），进入待正式开播`,
        payload: { issuedInfo: data.issuedInfo },
      });
    });

    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.game_account_issue",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      after: { issuedInfo: data.issuedInfo },
    });
    return { ok: true };
  });
}

export async function recordRecruitV2FirstLive(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("登记正式开播日期", async () => {
    const data = RecordRecruitV2FirstLiveInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canLiveReview, "无开播登记与复评权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const due7 = addDaysToDateString(data.firstLiveDate, 7);
    const due14 = addDaysToDateString(data.firstLiveDate, 14);
    const now = new Date();
    const nextStatus: RecruitV2Status =
      candidate.status === "pending_first_live" || candidate.status === "pending_game_account"
        ? "live_reviewing"
        : candidate.status;

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          first_live_date: data.firstLiveDate,
          review_7d_due_date: due7,
          review_14d_due_date: due14,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "first_live_recorded",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `登记正式开播日期 ${data.firstLiveDate}（7天复评：${due7}，14天复评：${due14}）`,
        payload: { firstLiveDate: data.firstLiveDate, due7, due14 },
      });
    });

    return { ok: true };
  });
}

export async function submitRecruitV2Review7d(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("提交7天复评", async () => {
    const data = SubmitRecruitV2Review7dInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canLiveReview, "无7天复评权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    const nextStatus: RecruitV2Status =
      data.status === "eliminated" ? "rejected" : "live_reviewing";

    const label =
      data.status === "passed"
        ? "通过"
        : data.status === "needs_coaching"
          ? "重点辅导"
          : "淘汰终止";

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          review_7d_status: data.status,
          review_7d_live_days: data.liveDays ?? null,
          review_7d_avg_hours: data.avgHours,
          review_7d_summary: data.summary,
          review_7d_action_plan: data.actionPlan,
          review_7d_reviewer_user_id: access.actorUserId,
          review_7d_reviewed_at: now,
          closed_reason:
            data.status === "eliminated" ? `7天复评淘汰：${data.summary}` : candidate.closed_reason,
          closed_at: data.status === "eliminated" ? now : candidate.closed_at,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "review_7d_submitted",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `完成 7 天复评（结论：${label}）`,
        payload: { status: data.status, liveDays: data.liveDays ?? null },
      });
    });

    return { ok: true };
  });
}

export async function submitRecruitV2Review14d(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("提交14天复评", async () => {
    const data = SubmitRecruitV2Review14dInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canLiveReview, "无14天复评权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    const nextStatus: RecruitV2Status =
      data.status === "passed"
        ? "graduated"
        : data.status === "eliminated"
          ? "rejected"
          : "live_reviewing";

    const label =
      data.status === "passed"
        ? "正式通过转正"
        : data.status === "extended"
          ? "延长观察"
          : "淘汰终止";

    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: nextStatus,
          review_14d_status: data.status,
          review_14d_live_days: data.liveDays ?? null,
          review_14d_avg_hours: data.avgHours,
          review_14d_grade: data.grade ?? null,
          review_14d_summary: data.summary,
          review_14d_due_date:
            data.status === "extended" && data.nextReviewDate
              ? data.nextReviewDate
              : candidate.review_14d_due_date,
          review_14d_reviewer_user_id: access.actorUserId,
          review_14d_reviewed_at: now,
          closed_reason:
            data.status === "eliminated"
              ? `14天复评淘汰：${data.summary}`
              : candidate.closed_reason,
          closed_at:
            data.status === "eliminated" || data.status === "passed" ? now : candidate.closed_at,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "review_14d_submitted",
        from_status: candidate.status,
        to_status: nextStatus,
        summary: `完成 14 天复评（结论：${label}${data.grade ? ` / 定级 ${data.grade}` : ""}）`,
        payload: { status: data.status, grade: data.grade ?? null },
      });
    });

    return { ok: true };
  });
}

export async function terminateRecruitV2Candidate(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("终止/标记流失", async () => {
    const data = TerminateRecruitV2CandidateInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canTerminate, "无淘汰/标记流失权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    const label = data.targetStatus === "dropped" ? "标记流失" : "淘汰终止";
    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: data.targetStatus,
          closed_reason: data.reason,
          closed_at: now,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "candidate_terminated",
        from_status: candidate.status,
        to_status: data.targetStatus,
        summary: `${label}：${data.reason}`,
        payload: { targetStatus: data.targetStatus },
      });
    });
    return { ok: true };
  });
}

export async function reactivateRecruitV2Candidate(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("重新激活候选人", async () => {
    const data = ReactivateRecruitV2CandidateInput.parse(input);
    const access = await resolveRecruitV2Access();
    requirePoint(access.canTerminate, "无重新激活权限");

    const candidate = await findVisibleRecruitV2Candidate(data.candidateId, access);
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(recruit_v2_candidate)
        .set({
          status: data.targetStatus,
          closed_reason: null,
          closed_at: null,
          updated_at: now,
        })
        .where(eq(recruit_v2_candidate.id, candidate.id));
      await tx.insert(recruit_v2_event).values({
        candidate_id: candidate.id,
        actor_user_id: access.actorUserId,
        event_type: "candidate_reactivated",
        from_status: candidate.status,
        to_status: data.targetStatus,
        summary: `重新激活至阶段「${data.targetStatus}」${data.reason ? `：${data.reason}` : ""}`,
        payload: { targetStatus: data.targetStatus },
      });
    });
    return { ok: true };
  });
}

export async function deleteRecruitV2Candidate(input: unknown): Promise<RecruitV2ActionResult> {
  return runAction("删除候选人", async () => {
    const { id } = RecruitV2IdInput.parse(input);
    const access = await resolveRecruitV2Access();
    const candidate = await findVisibleRecruitV2Candidate(id, access);
    const canDelete =
      access.canTerminate ||
      (access.canCreateCandidate && candidate.recruiter_user_id === access.actorUserId);
    requirePoint(canDelete, "无删除该候选人权限（仅管理员/负责人或创建商务可删）");

    await db.delete(recruit_v2_candidate).where(eq(recruit_v2_candidate.id, candidate.id));
    await writeAuditLog({
      user_id: access.actorUserId,
      action: "recruit_v2.candidate_delete",
      target_type: "recruit_v2_candidate",
      target_id: candidate.id,
      before: {
        anchorName: candidate.anchor_name,
        wechatId: candidate.wechat_id,
        phone: candidate.phone,
        status: candidate.status,
      },
    });
    return { ok: true };
  });
}
