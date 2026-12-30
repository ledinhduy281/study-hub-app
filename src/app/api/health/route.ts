import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = performance.now();
  let dbStatus: "ok" | "error" | "local" = "local";
  let errorMsg: string | undefined;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.from("templates").select("id").limit(1);
      if (error) {
        dbStatus = "error";
        errorMsg = error.message;
      } else {
        dbStatus = "ok";
      }
    } catch (err) {
      dbStatus = "error";
      errorMsg = err instanceof Error ? err.message : "Database check failed";
    }
  }

  const latencyMs = Math.round(performance.now() - started);
  const healthy = dbStatus !== "error";

  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      service: "study-hub-app",
      latencyMs,
      checks: {
        supabase: dbStatus,
        ...(errorMsg ? { error: errorMsg } : {}),
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
