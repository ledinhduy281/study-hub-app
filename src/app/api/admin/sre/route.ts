import { NextResponse } from "next/server";
import { fetchGcpBackend, requireStandaloneAdmin } from "@/lib/auth/admin-session";
import {
  getActiveDwhProvider,
  getZeroCostSreOverview,
  runZeroCostSreProbe,
} from "@/lib/dwh/zero-cost-adapter";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  try {
    await requireStandaloneAdmin();
    const { provider, settings } = await getActiveDwhProvider();

    if (provider === "zero_cost") {
      const overview = await getZeroCostSreOverview(settings);
      return NextResponse.json(overview, { status: 200 });
    }

    try {
      const { status, data } = await fetchGcpBackend<Record<string, unknown>>("/v1/sre/overview");
      return NextResponse.json({ ...data, provider: "gcp" }, { status });
    } catch (gcpErr) {
      if (isSupabaseConfigured()) {
        const fallback = await getZeroCostSreOverview(settings);
        return NextResponse.json({
          ...fallback,
          gcpDisabled: true,
          gcpError: gcpErr instanceof Error ? gcpErr.message : "GCP backend unavailable",
        });
      }
      throw gcpErr;
    }
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST() {
  try {
    await requireStandaloneAdmin();
    const { provider } = await getActiveDwhProvider();
    if (provider === "zero_cost") {
      const result = await runZeroCostSreProbe();
      return NextResponse.json(result, { status: 200 });
    }
    try {
      const { status, data } = await fetchGcpBackend("/v1/sre/probe", {
        method: "POST",
      });
      return NextResponse.json(data, { status });
    } catch {
      const result = await runZeroCostSreProbe();
      return NextResponse.json(result, { status: 200 });
    }
  } catch (err) {
    return handleApiError(err);
  }
}
