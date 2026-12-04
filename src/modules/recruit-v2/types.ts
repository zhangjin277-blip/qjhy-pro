import type {
  RecruitV2ClaimStatus,
  RecruitV2ExamStatus,
  RecruitV2GameAccountStatus,
  RecruitV2Gender,
  RecruitV2Grade,
  RecruitV2GuildStatus,
  RecruitV2Platform,
  RecruitV2Review14dStatus,
  RecruitV2Review7dStatus,
  RecruitV2Status,
  RecruitV2VideoReviewStatus,
} from "@/db/schema";

export type {
  RecruitV2ClaimStatus,
  RecruitV2ExamStatus,
  RecruitV2GameAccountStatus,
  RecruitV2Gender,
  RecruitV2Grade,
  RecruitV2GuildStatus,
  RecruitV2Platform,
  RecruitV2Review14dStatus,
  RecruitV2Review7dStatus,
  RecruitV2Status,
  RecruitV2VideoReviewStatus,
};

export interface RecruitV2Capabilities {
  actorUserId: string;
  canCreateCandidate: boolean;
  canReviewVideo: boolean;
  canApplyClaim: boolean;
  canAssignClaim: boolean;
  canManageTraining: boolean;
  canConfigCourse: boolean;
  canRequestGameAccount: boolean;
  canIssueGameAccount: boolean;
  canLiveReview: boolean;
  canTerminate: boolean;
}

export interface RecruitV2StaffOption {
  userId: string;
  name: string;
}

export interface RecruitV2TrainingCourseView {
  id: string;
  title: string;
  category: string;
  description: string | null;
  resourceUrl: string | null;
  isRequired: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface RecruitV2TrialVideoView {
  id: string;
  version: number;
  sourceType: "nas" | "external_url";
  storagePath: string | null;
  externalUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  note: string | null;
  uploadedByUserId: string;
  uploadedByName: string;
  createdAt: string;
}

export interface RecruitV2ClaimApplicationView {
  id: string;
  applicantUserId: string;
  applicantName: string;
  planContent: string;
  schedulePlan: string | null;
  expectedGoal: string | null;
  status: RecruitV2ClaimStatus;
  decisionNote: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecruitV2TrainingCheckView {
  courseId: string;
  title: string;
  category: string;
  description: string | null;
  resourceUrl: string | null;
  isRequired: boolean;
  isActive: boolean;
  completed: boolean;
  checkedByName: string | null;
  checkedAt: string | null;
  note: string | null;
}

export interface RecruitV2EventView {
  id: number;
  actorName: string | null;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface RecruitV2ListRow {
  id: string;
  anchorName: string;
  wechatId: string;
  phone: string;
  gender: RecruitV2Gender;
  platform: RecruitV2Platform;
  gameProduct: string | null;
  sourceChannel: string | null;
  recruiterUserId: string;
  recruiterName: string;
  operatorUserId: string | null;
  operatorName: string | null;
  status: RecruitV2Status;
  trialVideoCount: number;
  videoReviewStatus: RecruitV2VideoReviewStatus;
  guildStatus: RecruitV2GuildStatus;
  claimApplicationCount: number;
  myClaimApplied: boolean;
  trainingCompletedCount: number;
  trainingRequiredCount: number;
  examStatus: RecruitV2ExamStatus;
  examPassedAt: string | null;
  gameAccountStatus: RecruitV2GameAccountStatus;
  gameAccountRequestedAt: string | null;
  gameAccountDeadlineAt: string | null;
  gameAccountIssuedAt: string | null;
  firstLiveDate: string | null;
  review7dDueDate: string | null;
  review7dStatus: RecruitV2Review7dStatus;
  review14dDueDate: string | null;
  review14dStatus: RecruitV2Review14dStatus;
  review14dGrade: RecruitV2Grade | null;
  updatedAt: string;
  createdAt: string;
}

export interface RecruitV2CandidateDetail extends RecruitV2ListRow {
  businessNote: string | null;
  videoReviewerName: string | null;
  videoReviewedAt: string | null;
  videoReviewNote: string | null;
  guildName: string | null;
  guildJoinInfo: string | null;
  guildContact: string | null;
  guildDouyinId: string | null;
  guildRealName: string | null;
  guildRealPhone: string | null;
  guildPolicyNote: string | null;
  guildJoinedAt: string | null;
  assignedByName: string | null;
  assignedAt: string | null;
  assignNote: string | null;
  examScore: number | null;
  examNote: string | null;
  examConfirmedByName: string | null;
  gameAccountGame: string | null;
  gameAccountPlatform: string | null;
  gameAccountRequirement: string | null;
  gameAccountRequestNote: string | null;
  gameAccountRequestedByName: string | null;
  gameAccountIssuedInfo: string | null;
  gameAccountIssueNote: string | null;
  gameAccountIssuedByName: string | null;
  review7dLiveDays: number | null;
  review7dAvgHours: string | null;
  review7dSummary: string | null;
  review7dActionPlan: string | null;
  review7dReviewerName: string | null;
  review7dReviewedAt: string | null;
  review14dLiveDays: number | null;
  review14dAvgHours: string | null;
  review14dSummary: string | null;
  review14dReviewerName: string | null;
  review14dReviewedAt: string | null;
  closedReason: string | null;
  closedAt: string | null;
  trialVideos: RecruitV2TrialVideoView[];
  claimApplications: RecruitV2ClaimApplicationView[];
  trainingChecks: RecruitV2TrainingCheckView[];
  events: RecruitV2EventView[];
}

export interface RecruitV2BoardData {
  rows: RecruitV2ListRow[];
  courses: RecruitV2TrainingCourseView[];
  staff: RecruitV2StaffOption[];
  capabilities: RecruitV2Capabilities;
}

export interface RecruitV2DuplicateMatch {
  id: string;
  anchorName: string;
  wechatId: string;
  phone: string;
  status: RecruitV2Status;
}
