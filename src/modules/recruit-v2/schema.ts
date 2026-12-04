import { z } from "zod";

import {
  RECRUIT_V2_EXAM_STATUSES,
  RECRUIT_V2_GENDERS,
  RECRUIT_V2_GRADES,
  RECRUIT_V2_PLATFORMS,
  RECRUIT_V2_REVIEW_14D_STATUSES,
  RECRUIT_V2_REVIEW_7D_STATUSES,
  RECRUIT_V2_STATUSES,
} from "@/db/schema";

const optionalTrimmed = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `长度不能超过 ${max} 个字符`)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式需为 YYYY-MM-DD");

export const EmptyRecruitV2Input = z.object({}).optional();

export const RecruitV2IdInput = z.object({
  id: z.string().min(1, "缺少候选人 ID"),
});

export const SaveRecruitV2CandidateInput = z.object({
  id: z.string().min(1).optional(),
  anchorName: z.string().trim().min(1, "请填写主播姓名").max(60, "姓名不能超过 60 字"),
  wechatId: z.string().trim().min(1, "请填写微信号").max(80, "微信号不能超过 80 字"),
  phone: z.string().trim().min(6, "请填写有效手机号/联系电话").max(30, "联系电话过长"),
  gender: z.enum(RECRUIT_V2_GENDERS).default("unspecified"),
  platform: z.enum(RECRUIT_V2_PLATFORMS).default("douyin"),
  gameProduct: optionalTrimmed(80),
  sourceChannel: optionalTrimmed(80),
  businessNote: optionalTrimmed(1000),
  forceCreateOnDuplicate: z.boolean().optional(),
  initialVideo: z
    .object({
      sourceType: z.enum(["nas", "external_url"]),
      storagePath: optionalTrimmed(500),
      externalUrl: optionalTrimmed(1000),
      fileName: optionalTrimmed(255),
      fileSize: z.number().int().nonnegative().optional().nullable(),
      mimeType: optionalTrimmed(120),
      note: optionalTrimmed(500),
    })
    .optional()
    .nullable(),
});

export const AddRecruitV2TrialVideoInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  sourceType: z.enum(["nas", "external_url"]),
  storagePath: optionalTrimmed(500),
  externalUrl: optionalTrimmed(1000),
  fileName: optionalTrimmed(255),
  fileSize: z.number().int().nonnegative().optional().nullable(),
  mimeType: optionalTrimmed(120),
  note: optionalTrimmed(500),
});

export const SubmitRecruitV2VideoReviewInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  decision: z.enum(["approved", "revision_needed", "rejected"]),
  reviewNote: optionalTrimmed(1000),
});

export const UpdateRecruitV2GuildInfoInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  guildDouyinId: z.string().trim().min(1, "请填写抖音号").max(100, "抖音号不能超过 100 字"),
  guildRealName: z.string().trim().min(1, "请填写实名人姓名").max(60, "实名人不能超过 60 字"),
  guildRealPhone: z.string().trim().min(6, "请填写有效实名手机号").max(30, "实名手机号过长"),
  guildPolicyNote: optionalTrimmed(2000),
});

export const ConfirmRecruitV2GuildJoinedInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  confirmNote: optionalTrimmed(500),
});

export const SubmitRecruitV2ClaimInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  planContent: z
    .string()
    .trim()
    .min(5, "请至少填写 5 个字的方案规划")
    .max(3000, "方案规划不能超过 3000 字"),
  schedulePlan: optionalTrimmed(1000),
  expectedGoal: optionalTrimmed(1000),
});

export const WithdrawRecruitV2ClaimInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
});

export const AssignRecruitV2OperatorInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  operatorUserId: z.string().min(1, "请选择分配的运营"),
  claimApplicationId: z.string().min(1).optional().nullable(),
  assignNote: optionalTrimmed(1000),
});

export const ToggleRecruitV2TrainingCheckInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  courseId: z.string().min(1, "缺少课程 ID"),
  completed: z.boolean(),
  note: optionalTrimmed(500),
});

export const ConfirmRecruitV2ExamInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  examStatus: z.enum(RECRUIT_V2_EXAM_STATUSES),
  examScore: z.number().int().min(0).max(100).optional().nullable(),
  examNote: optionalTrimmed(1000),
});

export const SaveRecruitV2TrainingCourseInput = z.object({
  id: z.string().min(1).optional(),
  title: z.string().trim().min(1, "请填写课程名称").max(120, "课程名称不能超过 120 字"),
  category: z.string().trim().min(1, "请填写课程分类").max(60).default("通用培训"),
  description: optionalTrimmed(500),
  resourceUrl: optionalTrimmed(1000),
  isRequired: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(50),
});

export const DeleteRecruitV2TrainingCourseInput = z.object({
  id: z.string().min(1, "缺少课程 ID"),
});

export const RequestRecruitV2GameAccountInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  game: z.string().trim().min(1, "请填写申请的游戏/产品").max(100),
  platform: z.enum(RECRUIT_V2_PLATFORMS).default("douyin"),
  requirement: optionalTrimmed(500),
  requestNote: optionalTrimmed(1000),
});

export const IssueRecruitV2GameAccountInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  issuedInfo: z.string().trim().min(1, "请填写发放的游戏账号/UID/区服信息").max(1000),
  issueNote: optionalTrimmed(1000),
});

export const RecordRecruitV2FirstLiveInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  firstLiveDate: dateStringSchema,
});

export const SubmitRecruitV2Review7dInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  status: z.enum(RECRUIT_V2_REVIEW_7D_STATUSES).refine((v) => v !== "pending", {
    message: "请选择 7 天复评结论",
  }),
  liveDays: z.number().int().min(0).max(14).optional().nullable(),
  avgHours: optionalTrimmed(40),
  summary: z.string().trim().min(2, "请填写 7 天复评表现总结").max(2000),
  actionPlan: optionalTrimmed(1500),
});

export const SubmitRecruitV2Review14dInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  status: z.enum(RECRUIT_V2_REVIEW_14D_STATUSES).refine((v) => v !== "pending", {
    message: "请选择 14 天复评结论",
  }),
  liveDays: z.number().int().min(0).max(31).optional().nullable(),
  avgHours: optionalTrimmed(40),
  grade: z.enum(RECRUIT_V2_GRADES).optional().nullable(),
  summary: z.string().trim().min(2, "请填写 14 天复评表现总结").max(2000),
  nextReviewDate: dateStringSchema.optional().nullable(),
});

export const TerminateRecruitV2CandidateInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  targetStatus: z.enum(["rejected", "dropped"]),
  reason: z.string().trim().min(2, "请填写终止/流失原因").max(1000),
});

export const ReactivateRecruitV2CandidateInput = z.object({
  candidateId: z.string().min(1, "缺少候选人 ID"),
  targetStatus: z
    .enum(RECRUIT_V2_STATUSES)
    .refine((s) => s !== "rejected" && s !== "dropped" && s !== "graduated", {
      message: "请选择有效的恢复阶段",
    }),
  reason: optionalTrimmed(500),
});
