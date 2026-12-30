import { NextResponse } from "next/server";
import {
  callSupabaseAdminRpc,
  fetchGcpBackend,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  try {
    await requireStandaloneAdmin();

    try {
      const { status, data } = await fetchGcpBackend("/v1/dashboard");
      return NextResponse.json(data, { status });
    } catch (gcpErr) {
      // Graceful fallback when GCP backend is unreachable or switched off
      let settings: Record<string, unknown> = {
        enabled: false,
        auto_cutoff_date: "2027-01-26",
      };
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        try {
          settings = await callSupabaseAdminRpc<Record<string, unknown>>("admin_get_settings", {
            p_secret: getAdminInternalSecret(),
          });
        } catch {
          // ignore
        }
      }
      return NextResponse.json(
        {
          gcpDisabled: true,
          gcpError: gcpErr instanceof Error ? gcpErr.message : "GCP backend unavailable.",
          settings,
        },
        { status: 200 }
      );
    }
  } catch (err) {
    return handleApiError(err);
  }
}
