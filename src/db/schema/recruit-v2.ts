import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const RECRUIT_V2_STATUSES = [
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
] as const;
export type RecruitV2Status = (typeof RECRUIT_V2_STATUSES)[number];

export const RECRUIT_V2_PLATFORMS = ["douyin", "kuaishou", "other"] as const;
export type RecruitV2Platform = (typeof RECRUIT_V2_PLATFORMS)[number];

export const RECRUIT_V2_GENDERS = ["female", "male", "unspecified"] as const;
export type RecruitV2Gender = (typeof RECRUIT_V2_GENDERS)[number];

export const RECRUIT_V2_VIDEO_REVIEW_STATUSES = [
  "pending",
  "approved",
  "revision_needed",
  "rejected",
] as const;
export type RecruitV2VideoReviewStatus = (typeof RECRUIT_V2_VIDEO_REVIEW_STATUSES)[number];

export const RECRUIT_V2_GUILD_STATUSES = ["not_sent", "sent", "joined"] as const;
export type RecruitV2GuildStatus = (typeof RECRUIT_V2_GUILD_STATUSES)[number];

export const RECRUIT_V2_EXAM_STATUSES = ["pending", "passed", "failed"] as const;
export type RecruitV2ExamStatus = (typeof RECRUIT_V2_EXAM_STATUSES)[number];

export const RECRUIT_V2_GAME_ACCOUNT_STATUSES = ["not_requested", "requested", "issued"] as const;
export type RecruitV2GameAccountStatus = (typeof RECRUIT_V2_GAME_ACCOUNT_STATUSES)[number];

export const RECRUIT_V2_REVIEW_7D_STATUSES = [
  "pending",
  "passed",
  "needs_coaching",
  "eliminated",
] as const;
export type RecruitV2Review7dStatus = (typeof RECRUIT_V2_REVIEW_7D_STATUSES)[number];

export const RECRUIT_V2_REVIEW_14D_STATUSES = [
  "pending",
  "passed",
  "extended",
  "eliminated",
] as const;
export type RecruitV2Review14dStatus = (typeof RECRUIT_V2_REVIEW_14D_STATUSES)[number];

export const RECRUIT_V2_GRADES = ["A", "B", "C"] as const;
export type RecruitV2Grade = (typeof RECRUIT_V2_GRADES)[number];

export const RECRUIT_V2_CLAIM_STATUSES = [
  "pending",
  "selected",
  "not_selected",
  "withdrawn",
] as const;
export type RecruitV2ClaimStatus = (typeof RECRUIT_V2_CLAIM_STATUSES)[number];

export const recruit_v2_candidate = pgTable(
  "recruit_v2_candidate",
  {
    id: text("id").primaryKey(),
    anchor_name: text("anchor_name").notNull(),
    wechat_id: text("wechat_id").notNull(),
    phone: text("phone").notNull(),
    gender: text("gender", { enum: RECRUIT_V2_GENDERS }).notNull().default("unspecified"),
    platform: text("platform", { enum: RECRUIT_V2_PLATFORMS }).notNull().default("douyin"),
    game_product: text("game_product"),
    source_channel: text("source_channel"),
    business_note: text("business_note"),
    recruiter_user_id: text("recruiter_user_id").notNull(),
    status: text("status", { enum: RECRUIT_V2_STATUSES }).notNull().default("pending_trial_video"),

    // 2. 试播视频运营审核 + 入会信息
    video_review_status: text("video_review_status", { enum: RECRUIT_V2_VIDEO_REVIEW_STATUSES })
      .notNull()
      .default("pending"),
    video_reviewer_user_id: text("video_reviewer_user_id"),
    video_reviewed_at: timestamp("video_reviewed_at", { withTimezone: true }),
    video_review_note: text("video_review_note"),
    guild_name: text("guild_name"),
    guild_join_info: text("guild_join_info"),
    guild_contact: text("guild_contact"),
    guild_douyin_id: text("guild_douyin_id"),
    guild_real_name: text("guild_real_name"),
    guild_real_phone: text("guild_real_phone"),
    guild_policy_note: text("guild_policy_note"),
    guild_status: text("guild_status", { enum: RECRUIT_V2_GUILD_STATUSES })
      .notNull()
      .default("not_sent"),
    guild_joined_at: timestamp("guild_joined_at", { withTimezone: true }),

    // 3. 运营领用与负责人分配
    operator_user_id: text("operator_user_id"),
    assigned_by_user_id: text("assigned_by_user_id"),
    assigned_at: timestamp("assigned_at", { withTimezone: true }),
    assign_note: text("assign_note"),

    // 4. 培训考试确认
    exam_status: text("exam_status", { enum: RECRUIT_V2_EXAM_STATUSES })
      .notNull()
      .default("pending"),
    exam_score: integer("exam_score"),
    exam_note: text("exam_note"),
    exam_confirmed_by_user_id: text("exam_confirmed_by_user_id"),
    exam_passed_at: timestamp("exam_passed_at", { withTimezone: true }),

    // 5. 游戏账号申请（24h SLA）
    game_account_status: text("game_account_status", { enum: RECRUIT_V2_GAME_ACCOUNT_STATUSES })
      .notNull()
      .default("not_requested"),
    game_account_game: text("game_account_game"),
    game_account_platform: text("game_account_platform"),
    game_account_requirement: text("game_account_requirement"),
    game_account_request_note: text("game_account_request_note"),
    game_account_requested_by_user_id: text("game_account_requested_by_user_id"),
    game_account_requested_at: timestamp("game_account_requested_at", { withTimezone: true }),
    game_account_deadline_at: timestamp("game_account_deadline_at", { withTimezone: true }),
    game_account_issued_info: text("game_account_issued_info"),
    game_account_issue_note: text("game_account_issue_note"),
    game_account_issued_by_user_id: text("game_account_issued_by_user_id"),
    game_account_issued_at: timestamp("game_account_issued_at", { withTimezone: true }),

    // 6. 正式开播 & 7天 / 14天复评
    first_live_date: date("first_live_date", { mode: "string" }),
    review_7d_due_date: date("review_7d_due_date", { mode: "string" }),
    review_7d_status: text("review_7d_status", { enum: RECRUIT_V2_REVIEW_7D_STATUSES })
      .notNull()
      .default("pending"),
    review_7d_live_days: integer("review_7d_live_days"),
    review_7d_avg_hours: text("review_7d_avg_hours"),
    review_7d_summary: text("review_7d_summary"),
    review_7d_action_plan: text("review_7d_action_plan"),
    review_7d_reviewer_user_id: text("review_7d_reviewer_user_id"),
    review_7d_reviewed_at: timestamp("review_7d_reviewed_at", { withTimezone: true }),

    review_14d_due_date: date("review_14d_due_date", { mode: "string" }),
    review_14d_status: text("review_14d_status", { enum: RECRUIT_V2_REVIEW_14D_STATUSES })
      .notNull()
      .default("pending"),
    review_14d_live_days: integer("review_14d_live_days"),
    review_14d_avg_hours: text("review_14d_avg_hours"),
    review_14d_summary: text("review_14d_summary"),
    review_14d_grade: text("review_14d_grade", { enum: RECRUIT_V2_GRADES }),
    review_14d_reviewer_user_id: text("review_14d_reviewer_user_id"),
    review_14d_reviewed_at: timestamp("review_14d_reviewed_at", { withTimezone: true }),

    // 终态记录
    closed_reason: text("closed_reason"),
    closed_at: timestamp("closed_at", { withTimezone: true }),

    created_by_user_id: text("created_by_user_id").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idx_status_updated: index("idx_recruit_v2_candidate_status_updated").on(t.status, t.updated_at),
    idx_recruiter: index("idx_recruit_v2_candidate_recruiter").on(t.recruiter_user_id),
    idx_operator: index("idx_recruit_v2_candidate_operator").on(t.operator_user_id),
    idx_phone: index("idx_recruit_v2_candidate_phone").on(t.phone),
    idx_wechat: index("idx_recruit_v2_candidate_wechat").on(t.wechat_id),
  }),
);

export const recruit_v2_trial_video = pgTable(
  "recruit_v2_trial_video",
  {
    id: text("id").primaryKey(),
    candidate_id: text("candidate_id")
      .notNull()
      .references(() => recruit_v2_candidate.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    source_type: text("source_type", { enum: ["nas", "external_url"] }).notNull(),
    storage_path: text("storage_path"),
    external_url: text("external_url"),
    file_name: text("file_name"),
    file_size: bigint("file_size", { mode: "number" }),
    mime_type: text("mime_type"),
    note: text("note"),
    uploaded_by_user_id: text("uploaded_by_user_id").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idx_candidate_version: index("idx_recruit_v2_trial_video_candidate").on(
      t.candidate_id,
      t.version,
    ),
  }),
);

export const recruit_v2_claim_application = pgTable(
  "recruit_v2_claim_application",
  {
    id: text("id").primaryKey(),
    candidate_id: text("candidate_id")
      .notNull()
      .references(() => recruit_v2_candidate.id, { onDelete: "cascade" }),
    applicant_user_id: text("applicant_user_id").notNull(),
    plan_content: text("plan_content").notNull(),
    schedule_plan: text("schedule_plan"),
    expected_goal: text("expected_goal"),
    status: text("status", { enum: RECRUIT_V2_CLAIM_STATUSES }).notNull().default("pending"),
    decision_note: text("decision_note"),
    decided_by_user_id: text("decided_by_user_id"),
    decided_at: timestamp("decided_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uq_candidate_applicant: unique("uq_recruit_v2_claim_candidate_applicant").on(
      t.candidate_id,
      t.applicant_user_id,
    ),
    idx_candidate_status: index("idx_recruit_v2_claim_candidate_status").on(
      t.candidate_id,
      t.status,
    ),
  }),
);

export const recruit_v2_training_course = pgTable(
  "recruit_v2_training_course",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull().default("通用培训"),
    description: text("description"),
    resource_url: text("resource_url"),
    is_required: boolean("is_required").notNull().default(true),
    is_active: boolean("is_active").notNull().default(true),
    sort_order: integer("sort_order").notNull().default(0),
    created_by_user_id: text("created_by_user_id").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idx_active_sort: index("idx_recruit_v2_training_course_sort").on(t.is_active, t.sort_order),
  }),
);

export const recruit_v2_training_check = pgTable(
  "recruit_v2_training_check",
  {
    id: serial("id").primaryKey(),
    candidate_id: text("candidate_id")
      .notNull()
      .references(() => recruit_v2_candidate.id, { onDelete: "cascade" }),
    course_id: text("course_id")
      .notNull()
      .references(() => recruit_v2_training_course.id, { onDelete: "cascade" }),
    course_title_snapshot: text("course_title_snapshot").notNull(),
    completed: boolean("completed").notNull().default(false),
    checked_by_user_id: text("checked_by_user_id"),
    checked_at: timestamp("checked_at", { withTimezone: true }),
    note: text("note"),
  },
  (t) => ({
    uq_candidate_course: unique("uq_recruit_v2_training_check_candidate_course").on(
      t.candidate_id,
      t.course_id,
    ),
    idx_candidate: index("idx_recruit_v2_training_check_candidate").on(t.candidate_id),
  }),
);

export const recruit_v2_event = pgTable(
  "recruit_v2_event",
  {
    id: serial("id").primaryKey(),
    candidate_id: text("candidate_id")
      .notNull()
      .references(() => recruit_v2_candidate.id, { onDelete: "cascade" }),
    actor_user_id: text("actor_user_id"),
    event_type: text("event_type").notNull(),
    from_status: text("from_status"),
    to_status: text("to_status"),
    summary: text("summary").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    idx_candidate_time: index("idx_recruit_v2_event_candidate_time").on(
      t.candidate_id,
      t.created_at,
    ),
  }),
);
