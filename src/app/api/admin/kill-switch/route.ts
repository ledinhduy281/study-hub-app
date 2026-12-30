import { NextResponse } from "next/server";
import { z } from "zod";
import {
  callSupabaseAdminRpc,
  fetchGcpBackend,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const SwitchSchema = z.object({
  enabled: z.boolean(),
  autoCutoffDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET() {
  try {
    await requireStandaloneAdmin();
    try {
      const { status, data } = await fetchGcpBackend("/v1/kill-switch");
      return NextResponse.json(data, { status });
    } catch (gcpErr) {
      let settings = { enabled: false, auto_cutoff_date: "2027-01-26" };
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        settings = await callSupabaseAdminRpc("admin_get_settings", {
          p_secret: getAdminInternalSecret(),
        });
      }
      return NextResponse.json({
        settings,
        scheduler: { exists: false, state: "UNREACHABLE", error: String(gcpErr) },
      });
    }
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStandaloneAdmin();
    const body = SwitchSchema.parse(await request.json());
    const cutoff = body.autoCutoffDate || "2027-01-26";
    try {
      const { status, data } = await fetchGcpBackend("/v1/kill-switch", {
        method: "POST",
        body: { enabled: body.enabled, autoCutoffDate: cutoff },
      });
      return NextResponse.json(data, { status });
    } catch (gcpErr) {
      // Fallback: update Supabase setting directly so the ELT job still respects the switch
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        const updated = await callSupabaseAdminRpc("admin_set_gcp_switch", {
          p_secret: getAdminInternalSecret(),
          p_enabled: body.enabled,
          p_cutoff_date: cutoff,
        });
        return NextResponse.json({
          ok: true,
          settings: updated,
          scheduler: { action: "error", error: String(gcpErr) },
        });
      }
      throw gcpErr;
    }
  } catch (err) {
    return handleApiError(err);
  }
}
