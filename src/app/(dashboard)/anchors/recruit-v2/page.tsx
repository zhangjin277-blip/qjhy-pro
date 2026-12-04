import { redirect } from "next/navigation";

import { getCurrentDingtalkUser } from "@/lib/auth/page-auth";
import { resolvePermission } from "@/modules/permissions/server";
import { listProducts } from "@/modules/product-config/server";
import { listRecruitV2Board } from "@/modules/recruit-v2/server";

import { RecruitV2Client } from "./_components/recruit-v2-client";

export default async function RecruitV2Page() {
  const identity = await getCurrentDingtalkUser();
  if (identity.kind === "unauth") redirect("/login");
  if (identity.kind === "user_not_synced") {
    return <div className="p-8 text-sm text-muted-foreground">当前钉钉账号未同步。</div>;
  }
  if (!identity.isEmergency) {
    const permission = await resolvePermission(identity.dingtalkUserId, "recruit_v2");
    if (permission.scope === "none" && permission.points.size === 0) {
      return <div className="p-8 text-sm text-muted-foreground">暂无新版商务招募板块权限。</div>;
    }
  }

  const [board, products] = await Promise.all([listRecruitV2Board(), listProducts()]);

  return (
    <div className="min-w-0 max-w-full space-y-3 px-1 py-1 md:px-1.5 md:py-1.5">
      <RecruitV2Client
        initialBoard={board}
        products={products.map((product) => product.productName)}
      />
    </div>
  );
}
