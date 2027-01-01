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
  enabled: z.boolean().optional(),
  autoCutoffDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dwhProvider: z.enum(["gcp", "zero_cost"]).optional(),
});

export async function GET() {
  try {
    await requireStandaloneAdmin();
    let settings: Record<string, unknown> = {
      enabled: true,
      auto_cutoff_date: "2027-01-26",
      dwh_provider: "gcp",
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

    try {
      const { status, data } = await fetchGcpBackend<{
        settings?: Record<string, unknown>;
        scheduler?: Record<string, unknown>;
      }>("/v1/kill-switch");
      return NextResponse.json(
        {
          settings: { ...settings, ...(data.settings || {}) },
          scheduler: data.scheduler || {},
        },
        { status }
      );
    } catch (gcpErr) {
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

    // Handle 1-click DWH Provider switch (gcp <-> zero_cost)
    if (body.dwhProvider && body.enabled === undefined) {
      if (!isSupabaseConfigured() || !getAdminInternalSecret()) {
        return NextResponse.json(
          { error: "Supabase chưa được cấu hình để chuyển DWH provider." },
          { status: 500 }
        );
      }
      const updated = await callSupabaseAdminRpc<Record<string, unknown>>(
        "admin_set_dwh_provider",
        {
          p_secret: getAdminInternalSecret(),
          p_provider: body.dwhProvider,
        }
      );
      return NextResponse.json({ ok: true, settings: updated }, { status: 200 });
    }

    const enabled = body.enabled !== false;
    const cutoff = body.autoCutoffDate || "2027-01-26";
    if (body.dwhProvider && isSupabaseConfigured() && getAdminInternalSecret()) {
      await callSupabaseAdminRpc("admin_set_dwh_provider", {
        p_secret: getAdminInternalSecret(),
        p_provider: body.dwhProvider,
      });
    }

    try {
      const { status, data } = await fetchGcpBackend("/v1/kill-switch", {
        method: "POST",
        body: { enabled, autoCutoffDate: cutoff },
      });
      return NextResponse.json(data, { status });
    } catch (gcpErr) {
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        const updated = await callSupabaseAdminRpc("admin_set_gcp_switch", {
          p_secret: getAdminInternalSecret(),
          p_enabled: enabled,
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
