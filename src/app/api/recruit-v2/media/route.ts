import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";

import {
  findVisibleRecruitV2VideoByPath,
  resolveRecruitV2Access,
} from "@/modules/recruit-v2/server";

export const runtime = "nodejs";

function mimeForPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".mp4") || lower.endsWith(".m4v")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".avi")) return "video/x-msvideo";
  if (lower.endsWith(".mkv")) return "video/x-matroska";
  return "application/octet-stream";
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("path") ?? "";
  if (!raw.startsWith("/uploads/recruit-v2/trial-videos/")) {
    return new NextResponse("Not Found", { status: 404 });
  }

  let access;
  try {
    access = await resolveRecruitV2Access();
  } catch {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const root = process.env.RECRUIT_V2_NAS_PATH || process.env.EDITING_NAS_PATH;
  if (!root) {
    return new NextResponse("Not Found", { status: 404 });
  }
  try {
    if (!(await findVisibleRecruitV2VideoByPath(raw, access))) {
      return new NextResponse("Not Found", { status: 404 });
    }
  } catch {
    return new NextResponse("Not Found", { status: 404 });
  }

  const rel = raw.replace(/^\/uploads\/recruit-v2\//, "");
  const full = resolve(join(root, rel));
  if (relative(resolve(root), full).startsWith("..")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  let size: number;
  let safeFull: string;
  try {
    const realRoot = await realpath(root);
    const realFull = await realpath(full);
    if (relative(realRoot, realFull).startsWith("..")) {
      return new NextResponse("Forbidden", { status: 403 });
    }
    safeFull = realFull;
    size = (await stat(realFull)).size;
  } catch {
    return new NextResponse("Not Found", { status: 404 });
  }

  const range = req.headers.get("range");
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0;
  let end = size - 1;
  if (match) {
    if (match[1]) start = Number(match[1]);
    if (match[2]) end = Number(match[2]);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new NextResponse("Range Not Satisfiable", { status: 416 });
    }
  }

  const stream = createReadStream(safeFull, { start, end });
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    status: match ? 206 : 200,
    headers: {
      "Content-Type": mimeForPath(full),
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(match ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}
