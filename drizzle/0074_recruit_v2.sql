-- 商务招募（新版）全链路表结构与权限初始化
-- 独立于老 business_recruitment 表，不影响现有数据与路由

CREATE TABLE IF NOT EXISTS "recruit_v2_candidate" (
  "id" text PRIMARY KEY NOT NULL,
  "anchor_name" text NOT NULL,
  "wechat_id" text NOT NULL,
  "phone" text NOT NULL,
  "gender" text DEFAULT 'unspecified' NOT NULL,
  "platform" text DEFAULT 'douyin' NOT NULL,
  "game_product" text,
  "source_channel" text,
  "business_note" text,
  "recruiter_user_id" text NOT NULL,
  "status" text DEFAULT 'pending_trial_video' NOT NULL,

  "video_review_status" text DEFAULT 'pending' NOT NULL,
  "video_reviewer_user_id" text,
  "video_reviewed_at" timestamp with time zone,
  "video_review_note" text,
  "guild_name" text,
  "guild_join_info" text,
  "guild_contact" text,
  "guild_status" text DEFAULT 'not_sent' NOT NULL,
  "guild_joined_at" timestamp with time zone,

  "operator_user_id" text,
  "assigned_by_user_id" text,
  "assigned_at" timestamp with time zone,
  "assign_note" text,

  "exam_status" text DEFAULT 'pending' NOT NULL,
  "exam_score" integer,
  "exam_note" text,
  "exam_confirmed_by_user_id" text,
  "exam_passed_at" timestamp with time zone,

  "game_account_status" text DEFAULT 'not_requested' NOT NULL,
  "game_account_game" text,
  "game_account_platform" text,
  "game_account_requirement" text,
  "game_account_request_note" text,
  "game_account_requested_by_user_id" text,
  "game_account_requested_at" timestamp with time zone,
  "game_account_deadline_at" timestamp with time zone,
  "game_account_issued_info" text,
  "game_account_issue_note" text,
  "game_account_issued_by_user_id" text,
  "game_account_issued_at" timestamp with time zone,

  "first_live_date" date,
  "review_7d_due_date" date,
  "review_7d_status" text DEFAULT 'pending' NOT NULL,
  "review_7d_live_days" integer,
  "review_7d_avg_hours" text,
  "review_7d_summary" text,
  "review_7d_action_plan" text,
  "review_7d_reviewer_user_id" text,
  "review_7d_reviewed_at" timestamp with time zone,

  "review_14d_due_date" date,
  "review_14d_status" text DEFAULT 'pending' NOT NULL,
  "review_14d_live_days" integer,
  "review_14d_avg_hours" text,
  "review_14d_summary" text,
  "review_14d_grade" text,
  "review_14d_reviewer_user_id" text,
  "review_14d_reviewed_at" timestamp with time zone,

  "closed_reason" text,
  "closed_at" timestamp with time zone,

  "created_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_candidate_status_updated"
  ON "recruit_v2_candidate" ("status", "updated_at");
CREATE INDEX IF NOT EXISTS "idx_recruit_v2_candidate_recruiter"
  ON "recruit_v2_candidate" ("recruiter_user_id");
CREATE INDEX IF NOT EXISTS "idx_recruit_v2_candidate_operator"
  ON "recruit_v2_candidate" ("operator_user_id");
CREATE INDEX IF NOT EXISTS "idx_recruit_v2_candidate_phone"
  ON "recruit_v2_candidate" ("phone");
CREATE INDEX IF NOT EXISTS "idx_recruit_v2_candidate_wechat"
  ON "recruit_v2_candidate" ("wechat_id");

CREATE TABLE IF NOT EXISTS "recruit_v2_trial_video" (
  "id" text PRIMARY KEY NOT NULL,
  "candidate_id" text NOT NULL REFERENCES "recruit_v2_candidate"("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "source_type" text NOT NULL,
  "storage_path" text,
  "external_url" text,
  "file_name" text,
  "file_size" bigint,
  "mime_type" text,
  "note" text,
  "uploaded_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_trial_video_candidate"
  ON "recruit_v2_trial_video" ("candidate_id", "version");

CREATE TABLE IF NOT EXISTS "recruit_v2_claim_application" (
  "id" text PRIMARY KEY NOT NULL,
  "candidate_id" text NOT NULL REFERENCES "recruit_v2_candidate"("id") ON DELETE CASCADE,
  "applicant_user_id" text NOT NULL,
  "plan_content" text NOT NULL,
  "schedule_plan" text,
  "expected_goal" text,
  "status" text DEFAULT 'pending' NOT NULL,
  "decision_note" text,
  "decided_by_user_id" text,
  "decided_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "uq_recruit_v2_claim_candidate_applicant" UNIQUE ("candidate_id", "applicant_user_id")
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_claim_candidate_status"
  ON "recruit_v2_claim_application" ("candidate_id", "status");

CREATE TABLE IF NOT EXISTS "recruit_v2_training_course" (
  "id" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "category" text DEFAULT '通用培训' NOT NULL,
  "description" text,
  "resource_url" text,
  "is_required" boolean DEFAULT true NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_training_course_sort"
  ON "recruit_v2_training_course" ("is_active", "sort_order");

CREATE TABLE IF NOT EXISTS "recruit_v2_training_check" (
  "id" serial PRIMARY KEY NOT NULL,
  "candidate_id" text NOT NULL REFERENCES "recruit_v2_candidate"("id") ON DELETE CASCADE,
  "course_id" text NOT NULL REFERENCES "recruit_v2_training_course"("id") ON DELETE CASCADE,
  "course_title_snapshot" text NOT NULL,
  "completed" boolean DEFAULT false NOT NULL,
  "checked_by_user_id" text,
  "checked_at" timestamp with time zone,
  "note" text,
  CONSTRAINT "uq_recruit_v2_training_check_candidate_course" UNIQUE ("candidate_id", "course_id")
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_training_check_candidate"
  ON "recruit_v2_training_check" ("candidate_id");

CREATE TABLE IF NOT EXISTS "recruit_v2_event" (
  "id" serial PRIMARY KEY NOT NULL,
  "candidate_id" text NOT NULL REFERENCES "recruit_v2_candidate"("id") ON DELETE CASCADE,
  "actor_user_id" text,
  "event_type" text NOT NULL,
  "from_status" text,
  "to_status" text,
  "summary" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_recruit_v2_event_candidate_time"
  ON "recruit_v2_event" ("candidate_id", "created_at");

-- 默认初始培训课程（可随时在页面中编辑、停用或新增）
INSERT INTO "recruit_v2_training_course"
  ("id", "title", "category", "description", "is_required", "is_active", "sort_order", "created_by_user_id")
VALUES
  ('rv2-course-rules', '平台规则与违禁词规范', '基础规范', '抖音/快手直播间合规红线、常见违禁词与申诉处理', true, true, 10, 'system'),
  ('rv2-course-setup', '直播设备与画面调试', '开播准备', 'OBS/伴侣推流设置、灯光麦位与游戏画面清晰度检查', true, true, 20, 'system'),
  ('rv2-course-script', '开播话术与互动技巧', '直播能力', '冷启动留人话术、节奏把控与粉丝互动引导', true, true, 30, 'system'),
  ('rv2-course-game', '游戏核心玩法与导流流程', '业务专项', '目标游戏核心卖点讲解、小风车/组件挂载与转化指引', true, true, 40, 'system')
ON CONFLICT ("id") DO NOTHING;

-- 独立权限模块 recruit_v2 岗位默认权限初始化
INSERT INTO "role_default_permission"
  ("position", "module", "scope", "points", "description", "updated_at")
VALUES
  (
    '总监',
    'recruit_v2',
    'all',
    '["candidate_create","video_review","claim_apply","claim_assign","training_manage","course_config","game_account_request","game_account_issue","live_review","candidate_terminate"]'::jsonb,
    '商务招募（新版）全流程管理',
    now()
  ),
  (
    '老板',
    'recruit_v2',
    'all',
    '["candidate_create","video_review","claim_apply","claim_assign","training_manage","course_config","game_account_request","game_account_issue","live_review","candidate_terminate"]'::jsonb,
    '商务招募（新版）全流程管理',
    now()
  ),
  (
    '运营',
    'recruit_v2',
    'all',
    '["claim_apply","training_manage","game_account_request","live_review"]'::jsonb,
    '查看招募列表、申请领用、培训勾选、游戏账号申请与开播复评',
    now()
  ),
  (
    '主管',
    'recruit_v2',
    'all',
    '["candidate_create","video_review","claim_apply","claim_assign","training_manage","course_config","game_account_request","game_account_issue","live_review","candidate_terminate"]'::jsonb,
    '试播审核、领用分配、课程维护与全流程跟进',
    now()
  ),
  (
    '商务',
    'recruit_v2',
    'self',
    '["candidate_create"]'::jsonb,
    '新建主播线索、上传试播视频、查看自己招募主播进度',
    now()
  ),
  (
    '经纪人',
    'recruit_v2',
    'self',
    '["candidate_create"]'::jsonb,
    '新建主播线索、上传试播视频、查看自己招募主播进度',
    now()
  )
ON CONFLICT ("position", "module") DO NOTHING;
