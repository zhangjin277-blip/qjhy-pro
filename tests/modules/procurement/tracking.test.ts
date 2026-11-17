import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/procurement/tracking/route";

vi.mock("@/modules/procurement", () => ({ requireProcurementAccess: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const request = (tracking_no: string) =>
  new Request("http://localhost/api/procurement/tracking", {
    method: "POST",
    body: JSON.stringify({ tracking_no }),
  });

describe("采购物流查询", () => {
  it("将15位77开头的单号按申通查询并返回轨迹", async () => {
    vi.stubEnv("KD100_KEY", "test-key");
    vi.stubEnv("KD100_CUSTOMER", "test-customer");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ status: "200", message: "ok", data: [{ context: "运输中" }] }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(request("777000000000001"));

    expect(response.status).toBe(200);
    const body = fetchMock.mock.calls[0]?.[1]?.body as URLSearchParams;
    expect(JSON.parse(body.get("param") ?? "{}")).toMatchObject({ com: "shentong" });
    expect((await response.json()).data).toEqual([{ context: "运输中" }]);
  });

  it("授权缺失时明确提示且不调用上游", async () => {
    vi.stubEnv("KD100_KEY", "");
    vi.stubEnv("KD100_CUSTOMER", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(request("777000000000001"));

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
