import { NextResponse } from "next/server";
import {
  callSupabaseAdminRpc,
  fetchGcpBackend,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import { getActiveDwhProvider, getZeroCostDashboard } from "@/lib/dwh/zero-cost-adapter";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  try {
    await requireStandaloneAdmin();
    const { provider, settings } = await getActiveDwhProvider();

    if (provider === "zero_cost") {
      try {
        const data = await getZeroCostDashboard(settings);
        return NextResponse.json(data, { status: 200 });
      } catch (err) {
        return NextResponse.json(
          {
            provider: "zero_cost",
            gcpDisabled: false,
            snapshotMissing: true,
            settings,
            error: err instanceof Error ? err.message : "Zero-Cost DWH unavailable.",
          },
          { status: 200 }
        );
      }
    }

    try {
      const { status, data } = await fetchGcpBackend<Record<string, unknown>>("/v1/dashboard");
      return NextResponse.json({ ...data, provider: "gcp" }, { status });
    } catch (gcpErr) {
      let fallbackSettings: Record<string, unknown> = {
        ...settings,
        enabled: false,
        auto_cutoff_date: settings.auto_cutoff_date || "2027-01-26",
      };
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        try {
          fallbackSettings = await callSupabaseAdminRpc<Record<string, unknown>>(
            "admin_get_settings",
            { p_secret: getAdminInternalSecret() }
          );
        } catch {
          // ignore
        }
      }
      return NextResponse.json(
        {
          provider: "gcp",
          gcpDisabled: true,
          gcpError: gcpErr instanceof Error ? gcpErr.message : "GCP backend unavailable.",
          settings: fallbackSettings,
        },
        { status: 200 }
      );
    }
  } catch (err) {
    return handleApiError(err);
  }
}
