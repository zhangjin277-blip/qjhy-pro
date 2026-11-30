import { AppError } from "@/lib/errors";
import { listGoals } from "@/modules/goals/server";
import { GoalsClient } from "./goals-client";
export const dynamic = "force-dynamic";
function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function GoalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    const [initial, params] = await Promise.all([
      listGoals(undefined, false, { resolveSources: false }),
      searchParams,
    ]);
    return (
      <GoalsClient
        initial={initial}
        initialFilters={{
          period: firstParam(params.period),
          project: firstParam(params.project),
          status: firstParam(params.status),
        }}
      />
    );
  } catch (error) {
    return (
      <main className="p-8">
        <h1 className="text-xl font-semibold">目标管理</h1>
        <p className="mt-4 text-slate-600">
          {error instanceof AppError ? error.message : "目标管理暂时无法加载，请稍后重试"}
        </p>
      </main>
    );
  }
}
