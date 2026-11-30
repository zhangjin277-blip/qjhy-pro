import "server-only";
import { db } from "@/db/client";
import { crawler_cookie_session } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { notifyCookieExpired } from "@/lib/notify";

export type Basecamp =
  | "cs"
  | "nc1"
  | "nc2"
  | "kuaishou"
  | "kuaishou_creator"
  | "lingji"
  | "douyin_creator"
  | "douyin_creator_xiao_mowan"
  | "wechat_creator"
  | "bilibili_creator"
  | "xiaohongshu_creator";

export interface CookieRecord {
  basecamp: Basecamp;
  cookies: Record<string, string>;
  status: "active" | "expired";
  captured_at: Date;
}

/**
 * 百应 sid_guard 会把到期时间编码在值里（通常是 URL 编码后的 Unix 秒数）。
 * 其他平台的网络请求 Cookie 不携带可靠的 Expires 元数据，不要用估算日期冒充真实到期日。
 */
function deriveExpiresAt(basecamp: Basecamp, cookies: Record<string, string>): Date | null {
  if (basecamp !== "cs") return null;
  const raw = cookies.sid_guard;
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    // 保留原值继续尝试匹配，避免异常 Cookie 阻断续期保存。
  }
  const unix = decoded.match(/(?:^|\|)(\d{10})(?:\||$)/)?.[1];
  if (unix) {
    const date = new Date(Number(unix) * 1000);
    if (!Number.isNaN(date.getTime())) return date;
  }
  const dateText = decoded.match(
    /[A-Z][a-z]{2},\s+\d{2}-[A-Z][a-z]{2}-\d{4}\s+\d{2}:\d{2}:\d{2}\s+GMT/i,
  )?.[0];
  if (dateText) {
    const date = new Date(dateText);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

/** 取当前 base 的 active cookies；无则抛错 */
export async function getActiveCookies(basecamp: Basecamp): Promise<Record<string, string>> {
  const [row] = await db
    .select()
    .from(crawler_cookie_session)
    .where(eq(crawler_cookie_session.basecamp, basecamp));
  if (!row || row.status !== "active") {
    throw new Error(`No active cookie for basecamp=${basecamp}`);
  }
  return row.cookies as Record<string, string>;
}

/** 标记 Cookie 失效（page-fetch 抛 CookieExpiredError 时调） */
export async function markCookieExpired(basecamp: Basecamp): Promise<void> {
  // 只在 active→expired 转换时更新并通知，避免失效后每次重试都刷屏
  const rows = await db
    .update(crawler_cookie_session)
    .set({ status: "expired", last_check_at: new Date(), updated_at: new Date() })
    .where(
      and(
        eq(crawler_cookie_session.basecamp, basecamp),
        eq(crawler_cookie_session.status, "active"),
      ),
    )
    .returning({ basecamp: crawler_cookie_session.basecamp });
  if (rows.length === 0) return; // 已是 expired，不重复通知
  const platform =
    basecamp === "kuaishou_creator"
      ? "快手创作者中心（AI漫剧）"
      : basecamp === "kuaishou"
        ? "快手工会后台"
        : basecamp === "lingji"
          ? "抖音灵机"
          : basecamp === "douyin_creator"
            ? "抖音创作者中心"
            : basecamp === "douyin_creator_xiao_mowan"
              ? "抖音创作者中心（小魔丸）"
              : basecamp === "wechat_creator"
                ? "视频号创作者中心"
                : basecamp === "bilibili_creator"
                  ? "B站创作中心"
                  : basecamp === "xiaohongshu_creator"
                    ? "小红书创作服务平台"
                    : "抖音";
  await notifyCookieExpired({ platform, basecamp });
}

/** admin 扫码续期后写入新 Cookie */
export async function saveCookies(
  basecamp: Basecamp,
  cookies: Record<string, string>,
): Promise<void> {
  const expiresAt = deriveExpiresAt(basecamp, cookies);
  await db
    .insert(crawler_cookie_session)
    .values({
      basecamp,
      cookies,
      status: "active",
      captured_at: new Date(),
      expires_at: expiresAt,
      last_check_at: new Date(),
      updated_at: new Date(),
    })
    .onConflictDoUpdate({
      target: crawler_cookie_session.basecamp,
      set: {
        cookies,
        status: "active",
        captured_at: new Date(),
        expires_at: expiresAt,
        last_check_at: new Date(),
        updated_at: new Date(),
      },
    });
}
