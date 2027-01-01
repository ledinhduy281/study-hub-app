import { NextResponse } from "next/server";
import { fetchGcpBackend, requireStandaloneAdmin } from "@/lib/auth/admin-session";
import { getActiveDwhProvider, triggerZeroCostSync } from "@/lib/dwh/zero-cost-adapter";
import { handleApiError } from "@/lib/api-error";

export async function POST() {
  try {
    await requireStandaloneAdmin();
    const { provider } = await getActiveDwhProvider();
    if (provider === "zero_cost") {
      const result = await triggerZeroCostSync();
      return NextResponse.json(result, { status: 200 });
    }
    const { status, data } = await fetchGcpBackend("/v1/pipeline/sync", {
      method: "POST",
    });
    return NextResponse.json(data, { status });
  } catch (err) {
    return handleApiError(err);
  }
}
