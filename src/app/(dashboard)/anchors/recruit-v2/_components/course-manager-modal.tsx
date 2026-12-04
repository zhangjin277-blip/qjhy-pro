"use client";

import { useState } from "react";
import { BookOpen, Edit3, Plus, Trash2, X } from "lucide-react";

import {
  deleteRecruitV2TrainingCourse,
  saveRecruitV2TrainingCourse,
  type RecruitV2TrainingCourseView,
} from "@/modules/recruit-v2";

interface Props {
  open: boolean;
  courses: RecruitV2TrainingCourseView[];
  onClose: () => void;
  onUpdated: (courses: RecruitV2TrainingCourseView[]) => void;
}

export function CourseManagerModal({ open, courses, onClose, onUpdated }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("通用培训");
  const [description, setDescription] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [isRequired, setIsRequired] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(50);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function startNew() {
    setEditingId(null);
    setTitle("");
    setCategory("通用培训");
    setDescription("");
    setResourceUrl("");
    setIsRequired(true);
    setIsActive(true);
    setSortOrder((courses.length + 1) * 10);
    setError(null);
  }

  function startEdit(course: RecruitV2TrainingCourseView) {
    setEditingId(course.id);
    setTitle(course.title);
    setCategory(course.category);
    setDescription(course.description ?? "");
    setResourceUrl(course.resourceUrl ?? "");
    setIsRequired(course.isRequired);
    setIsActive(course.isActive);
    setSortOrder(course.sortOrder);
    setError(null);
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    const res = await saveRecruitV2TrainingCourse({
      id: editingId ?? undefined,
      title,
      category,
      description: description || null,
      resourceUrl: resourceUrl || null,
      isRequired,
      isActive,
      sortOrder: Number(sortOrder) || 0,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onUpdated(res.courses);
    startNew();
  }

  async function handleDelete(course: RecruitV2TrainingCourseView) {
    setError(null);
    setSaving(true);
    const res = await deleteRecruitV2TrainingCourse({ id: course.id });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onUpdated(res.courses);
    if (editingId === course.id) startNew();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-r from-white via-white to-blue-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-sm shadow-blue-500/25">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                自定义培训课程管理
              </h2>
              <p className="text-xs text-slate-500">
                新增/编辑后的课程会自动出现在主播培训勾选清单中；已被勾选的课程删除时转为停用
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-5">
          {/* 左侧课程列表 */}
          <div className="space-y-2 md:col-span-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">
                现有课程（{courses.filter((c) => c.isActive).length} 门启用 / 共 {courses.length}{" "}
                门）
              </span>
              <button
                type="button"
                onClick={startNew}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                新增课程
              </button>
            </div>
            <div className="space-y-1.5">
              {courses.map((course) => (
                <div
                  key={course.id}
                  className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                    editingId === course.id
                      ? "border-primary bg-primary/5"
                      : course.isActive
                        ? "border-slate-200 bg-white"
                        : "border-slate-200 bg-slate-50 opacity-65"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-slate-900">{course.title}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        {course.category}
                      </span>
                      {course.isRequired ? (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                          必修
                        </span>
                      ) : (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                          选修
                        </span>
                      )}
                      {!course.isActive && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                          已停用
                        </span>
                      )}
                    </div>
                    {course.description && (
                      <p className="text-[11px] text-slate-500">{course.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(course)}
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-primary"
                      title="编辑"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDelete(course)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="删除 / 停用"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {courses.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                  暂无课程，请在右侧添加
                </div>
              )}
            </div>
          </div>

          {/* 右侧表单 */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 md:col-span-2">
            <div className="text-xs font-semibold text-slate-800">
              {editingId ? "编辑培训课程" : "添加新培训课程"}
            </div>
            {error && (
              <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                {error}
              </div>
            )}
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">课程名称 *</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：直播违禁词与申诉流程"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">分类</span>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="基础规范"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700">排序（小靠前）</span>
                <input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">课程说明</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="学习要点或考核标准（选填）"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">课件/文档链接（选填）</span>
              <input
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
              />
            </label>
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                />
                <span>必修课</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>启用</span>
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              {editingId && (
                <button
                  type="button"
                  onClick={startNew}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  取消编辑
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="rounded-md bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary/90 disabled:opacity-50"
              >
                {saving ? "保存中..." : editingId ? "保存修改" : "添加课程"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
