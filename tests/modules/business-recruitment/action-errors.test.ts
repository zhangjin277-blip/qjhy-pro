import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";

const mocks = vi.hoisted(() => ({ access: vi.fn(), transaction: vi.fn() }));
vi.mock("@/db/client", () => ({ db: { transaction: mocks.transaction } }));
vi.mock("@/lib/audit", () => ({ writeAuditLog: vi.fn() }));
vi.mock("@/modules/business-recruitment/server", () => ({}));
vi.mock("@/modules/business-recruitment/authz", () => ({
  resolveRecruitmentAccess: mocks.access,
  findVisibleRecruitmentCandidate: vi.fn(),
}));
import {
  saveRecruitmentOperationReview,
  saveRecruitmentBusinessReview,
  saveRecruitmentOnboarding,
} from "@/modules/business-recruitment/actions";

const review = {
  id: "12345678-1234-4234-8234-123456789012",
  operationReviewCount: 2,
  finalGrade: "B",
  operationFeedback: "试播表现良好",
  advance: true,
};
beforeEach(() => vi.resetAllMocks());
describe("招募表单错误返回", () => {
  it("空白运营反馈返回明确中文，且不写入数据", async () => {
    expect(await saveRecruitmentOperationReview({ ...review, operationFeedback: "  " })).toEqual({
      ok: false,
      error: "请填写运营反馈",
    });
    expect(mocks.access).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it.each([saveRecruitmentBusinessReview, saveRecruitmentOnboarding])(
    "其他步骤的校验错误也返回中文结果而非抛出异常",
    async (save) => {
      const result = await save({});
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/[\u4e00-\u9fff]/);
      expect(mocks.transaction).not.toHaveBeenCalled();
    },
  );
  it("权限错误保留中文说明", async () => {
    mocks.access.mockRejectedValue(new AppError("AUTH_FORBIDDEN", "无运营复评权限", 403));
    expect(await saveRecruitmentOperationReview(review)).toEqual({
      ok: false,
      error: "无运营复评权限",
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("未知异常不泄露数据库详情", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      mocks.access.mockRejectedValue(new Error("private database details"));
      const result = await saveRecruitmentOperationReview(review);
      expect(result).toEqual({ ok: false, error: "保存失败，请稍后重试；若仍失败，请联系管理员" });
    } finally {
      log.mockRestore();
    }
  });
});
