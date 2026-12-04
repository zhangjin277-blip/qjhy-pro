# 新版商务招募模块（recruit-v2）约定

- 独立于老 `/anchors/recruit`（`business-recruitment`），路由为 `/anchors/recruit-v2`，权限模块为 `recruit_v2`。
- 6 段主流程：`pending_trial_video` → `pending_video_review` → `open_for_claim` → `in_training` → `pending_game_account` → `pending_first_live` → `live_reviewing` → `graduated`（任意阶段可标记 `rejected` / `dropped`）。
- 试播视频支持 NAS 流式上传（存放于 `RECRUIT_V2_NAS_PATH || EDITING_NAS_PATH` 下 `recruit-v2/trial-videos/YYYY/MM/`）与外部视频链接两种方式，支持多版本留档。
- 运营领用支持多人并发提交方案规划，`assignRecruitV2Operator` 分配时同步把中选申请置为 `selected`、其余待定申请置为 `not_selected`。
- 培训课程库可自定义增删改；已被勾选过的课程删除时自动转为停用（`is_active = false`），保护历史勾选快照。
- 游戏账号 24h SLA：记录 `exam_passed_at` 与 `game_account_requested_at`，以 `game_account_requested_at + 24h` 作为发放截止线并高亮预警。
- `recruit_v2_event` 是不可变全流程时间线，所有主表变更均在事务内同步写入事件。
