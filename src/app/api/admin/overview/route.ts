import { NextResponse } from "next/server";
import {
  callSupabaseAdminRpc,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import { getAdminOverview } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  try {
    await requireStandaloneAdmin();
    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const snap = await callSupabaseAdminRpc<{ overview: unknown }>("admin_ops_snapshot", {
        p_secret: getAdminInternalSecret(),
      });
      return NextResponse.json({ overview: snap.overview });
    }
    const overview = await getAdminOverview();
    return NextResponse.json({ overview });
  } catch (err) {
    return handleApiError(err);
  }
}
