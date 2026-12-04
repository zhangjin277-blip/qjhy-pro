"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Link2, Upload, Video, X } from "lucide-react";

import {
  RECRUIT_V2_STATUS_LABEL,
  saveRecruitV2Candidate,
  type RecruitV2DuplicateMatch,
  type RecruitV2Gender,
  type RecruitV2Platform,
} from "@/modules/recruit-v2";

interface Props {
  open: boolean;
  products: string[];
  onClose: () => void;
  onCreated: (id: string) => void;
  onOpenExisting: (id: string) => void;
}

interface UploadedVideoMeta {
  storagePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export function CandidateCreateModal({
  open,
  products,
  onClose,
  onCreated,
  onOpenExisting,
}: Props) {
  const [anchorName, setAnchorName] = useState("");
  const [wechatId, setWechatId] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<RecruitV2Gender>("unspecified");
  const [platform, setPlatform] = useState<RecruitV2Platform>("douyin");
  const [gameProduct, setGameProduct] = useState("");
  const [sourceChannel, setSourceChannel] = useState("");
  const [businessNote, setBusinessNote] = useState("");

  const [videoMode, setVideoMode] = useState<"none" | "nas" | "external_url">("none");
  const [externalUrl, setExternalUrl] = useState("");
  const [videoNote, setVideoNote] = useState("");
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoMeta | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<RecruitV2DuplicateMatch[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  function resetForm() {
    setAnchorName("");
    setWechatId("");
    setPhone("");
    setGender("unspecified");
    setPlatform("douyin");
    setGameProduct("");
    setSourceChannel("");
    setBusinessNote("");
    setVideoMode("none");
    setExternalUrl("");
    setVideoNote("");
    setUploadedVideo(null);
    setUploadProgress(null);
    setError(null);
    setDuplicates(null);
  }

  function handleFileUpload(file: File) {
    setError(null);
    setUploading(true);
    setUploadProgress(0);
    const form = new FormData();
    form.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/recruit-v2/upload");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      setUploading(false);
      try {
        const res = JSON.parse(xhr.responseText) as {
          ok: boolean;
          error?: string;
          storagePath?: string;
          fileName?: string;
          fileSize?: number;
          mimeType?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && res.ok && res.storagePath) {
          setUploadedVideo({
            storagePath: res.storagePath,
            fileName: res.fileName ?? file.name,
            fileSize: res.fileSize ?? file.size,
            mimeType: res.mimeType ?? file.type,
          });
          setUploadProgress(100);
        } else {
          setError(res.error ?? "视频上传失败");
          setUploadProgress(null);
        }
      } catch {
        setError("视频上传响应解析失败");
        setUploadProgress(null);
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setUploadProgress(null);
      setError("网络异常，视频上传失败");
    };
    xhr.send(form);
  }

  async function submit(forceCreate = false) {
    setError(null);
    if (uploading) {
      setError("试播视频正在上传中，请稍候");
      return;
    }
    setSubmitting(true);
    const initialVideo =
      videoMode === "nas" && uploadedVideo
        ? {
            sourceType: "nas" as const,
            storagePath: uploadedVideo.storagePath,
            fileName: uploadedVideo.fileName,
            fileSize: uploadedVideo.fileSize,
            mimeType: uploadedVideo.mimeType,
            note: videoNote || null,
          }
        : videoMode === "external_url" && externalUrl.trim()
          ? {
              sourceType: "external_url" as const,
              externalUrl: externalUrl.trim(),
              note: videoNote || null,
            }
          : null;

    const result = await saveRecruitV2Candidate({
      anchorName,
      wechatId,
      phone,
      gender,
      platform,
      gameProduct: gameProduct || null,
      sourceChannel: sourceChannel || null,
      businessNote: businessNote || null,
      forceCreateOnDuplicate: forceCreate,
      initialVideo,
    });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      if (result.duplicates && result.duplicates.length > 0) {
        setDuplicates(result.duplicates);
      }
      return;
    }

    resetForm();
    onCreated(result.id);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-r from-white via-white to-blue-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-sm shadow-blue-500/25">
              <Video className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                商务新增主播
              </h2>
              <p className="text-xs text-slate-500">
                填写微信号、电话、姓名；试播视频可现在上传，也可建档后再补传
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {duplicates && duplicates.length > 0 && (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>发现相同手机号或微信号的已有记录：</span>
              </div>
              <div className="space-y-1">
                {duplicates.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded bg-white/80 px-2.5 py-1.5"
                  >
                    <span>
                      <strong>{item.anchorName}</strong> · 微信 {item.wechatId} · 电话 {item.phone}{" "}
                      ·{" "}
                      <span className="text-slate-600">{RECRUIT_V2_STATUS_LABEL[item.status]}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetForm();
                        onOpenExisting(item.id);
                      }}
                      className="text-primary hover:underline"
                    >
                      查看原记录
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submit(true)}
                  className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700"
                >
                  确认仍要新建
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">
                主播姓名 <span className="text-red-500">*</span>
              </span>
              <input
                value={anchorName}
                onChange={(e) => setAnchorName(e.target.value)}
                placeholder="例如：张三"
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">
                微信号 <span className="text-red-500">*</span>
              </span>
              <input
                value={wechatId}
                onChange={(e) => setWechatId(e.target.value)}
                placeholder="填写微信号"
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">
                联系电话 <span className="text-red-500">*</span>
              </span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="填写手机号"
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">性别</span>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as RecruitV2Gender)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              >
                <option value="unspecified">未填</option>
                <option value="female">女</option>
                <option value="male">男</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">意向平台</span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as RecruitV2Platform)}
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              >
                <option value="douyin">抖音</option>
                <option value="kuaishou">快手</option>
                <option value="other">其他</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">意向游戏/产品</span>
              <input
                list="recruit-v2-products"
                value={gameProduct}
                onChange={(e) => setGameProduct(e.target.value)}
                placeholder="可选"
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
              <datalist id="recruit-v2-products">
                {products.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700">来源渠道</span>
              <input
                value={sourceChannel}
                onChange={(e) => setSourceChannel(e.target.value)}
                placeholder="如 BOSS / 推荐 / 私信"
                className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700">商务备注</span>
            <textarea
              rows={2}
              value={businessNote}
              onChange={(e) => setBusinessNote(e.target.value)}
              placeholder="主播过往经验、设备条件、可开播时段等（选填）"
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm outline-none focus:border-primary"
            />
          </label>

          {/* 可选：建档时直接上传试播视频 */}
          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                <Video className="h-4 w-4 text-primary" />
                <span>试播视频（可选，也可建档后再补传）</span>
              </div>
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    ["none", "暂不上传"],
                    ["nas", "上传视频文件"],
                    ["external_url", "粘贴视频链接"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setVideoMode(key)}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      videoMode === key
                        ? "bg-primary text-white"
                        : "bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {videoMode === "nas" && (
              <div className="space-y-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.avi,.mkv,.m4v"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? "上传中..." : uploadedVideo ? "重新选择视频" : "选择本地试播视频"}
                  </button>
                  {uploadedVideo && (
                    <span className="truncate text-xs text-emerald-700">
                      已上传：{uploadedVideo.fileName}（
                      {(uploadedVideo.fileSize / 1024 / 1024).toFixed(1)} MB）
                    </span>
                  )}
                </div>
                {uploadProgress !== null && uploading && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {videoMode === "external_url" && (
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="粘贴网盘 / 飞书 / 钉钉等视频链接"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </div>
            )}

            {videoMode !== "none" && (
              <input
                value={videoNote}
                onChange={(e) => setVideoNote(e.target.value)}
                placeholder="试播视频说明（选填）"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={submitting || uploading}
            onClick={() => submit(false)}
            className="rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-4.5 py-1.5 text-xs font-medium text-white shadow-sm shadow-blue-500/25 transition-all hover:brightness-105 disabled:opacity-50"
          >
            {submitting ? "保存中..." : "确认新增"}
          </button>
        </div>
      </div>
    </div>
  );
}
