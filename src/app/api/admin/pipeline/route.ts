import { NextResponse } from "next/server";
import { fetchGcpBackend, requireStandaloneAdmin } from "@/lib/auth/admin-session";
import { handleApiError } from "@/lib/api-error";

export async function POST() {
  try {
    await requireStandaloneAdmin();
    const { status, data } = await fetchGcpBackend("/v1/pipeline/sync", {
      method: "POST",
    });
    return NextResponse.json(data, { status });
  } catch (err) {
    return handleApiError(err);
  }
}
