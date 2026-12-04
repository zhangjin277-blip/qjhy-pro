-- 新版商务招募：补充审核通过后的入会信息字段（抖音号、实名人、实名手机号、政策备注）
ALTER TABLE "recruit_v2_candidate"
  ADD COLUMN IF NOT EXISTS "guild_douyin_id" text,
  ADD COLUMN IF NOT EXISTS "guild_real_name" text,
  ADD COLUMN IF NOT EXISTS "guild_real_phone" text,
  ADD COLUMN IF NOT EXISTS "guild_policy_note" text;
