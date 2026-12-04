import { basename, extname, join } from "node:path";
import { NextRequest, NextResponse } from "next/server";

import { writeAuditLog } from "@/lib/audit";
import { isAppError } from "@/lib/errors";
import { moveTemp, parseUploadToTemp, removeTemp } from "@/modules/editing-storage/server";
import { resolveRecruitV2Access } from "@/modules/recruit-v2/server";

export const runtime = "nodejs";
export const maxDuration = 600;

const MAX_BYTES = 1024 * 1024 * 1024; // 1GB
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".avi", ".mkv", ".m4v"]);

function safeName(name: string): string {
  const ext = extname(name).toLowerCase();
  const stem =
    basename(name, ext)
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .slice(0, 80) || "trial";
  return `${stem}${ext}`;
}

export async function POST(req: NextRequest) {
  const root = process.env.RECRUIT_V2_NAS_PATH || process.env.EDITING_NAS_PATH;
  if (!root) {
    return NextResponse.json(
      { ok: false, error: "未配置 NAS 存储路径（EDITING_NAS_PATH）" },
      { status: 500 },
    );
  }

  let userId: string;
  try {
    const access = await resolveRecruitV2Access();
    if (!access.canCreateCandidate) {
      return NextResponse.json({ ok: false, error: "无上传试播视频权限" }, { status: 403 });
    }
    userId = access.actorUserId;
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "无上传权限" },
      { status: isAppError(error) ? error.httpStatus : 403 },
    );
  }

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES + 2 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: "视频不能超过 1GB" }, { status: 413 });
  }

  let parsed;
  try {
    parsed = await parseUploadToTemp(req, root);
    const ext = extname(parsed.fileName).toLowerCase();
    if (!VIDEO_EXT.has(ext)) {
      throw new Error("试播视频仅支持 MP4、MOV、WebM、AVI、MKV、M4V 格式");
    }
    if (parsed.bytes > MAX_BYTES) {
      throw new Error("视频不能超过 1GB");
    }
    const now = new Date();
    const dir = join(
      "recruit-v2",
      "trial-videos",
      String(now.getFullYear()),
      String(now.getMonth() + 1).padStart(2, "0"),
    );
    const fileName = `${parsed.md5.slice(0, 12)}-${safeName(parsed.fileName)}`;
    const relative = join(dir, fileName);
    await moveTemp(root, parsed.tmpRelPath, relative);
    const storagePath = `/uploads/recruit-v2/${relative.split("\\").join("/")}`;

    await writeAuditLog({
      user_id: userId,
      action: "recruit_v2.trial_video_upload",
      target_type: "recruit_v2_trial_video",
      target_id: storagePath,
      after: { fileName: parsed.fileName, bytes: parsed.bytes, mimeType: parsed.mimeType },
    });

    return NextResponse.json({
      ok: true,
      storagePath,
      fileName: parsed.fileName,
      fileSize: parsed.bytes,
      mimeType: parsed.mimeType,
    });
  } catch (error) {
    if (parsed) await removeTemp(root, parsed.tmpRelPath).catch(() => undefined);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "视频上传失败" },
      { status: 400 },
    );
  }
}
