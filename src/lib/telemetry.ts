import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface TelemetryEventInput {
  eventName: string;
  userId?: string | null;
  path?: string | null;
  hubId?: string | null;
  templateId?: string | null;
  category?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Non-blocking operational telemetry writer -> Supabase public.app_events
 * (extracted into BigQuery by the GCP ELT pipeline).
 */
export async function recordAppEvent(input: TelemetryEventInput): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.from("app_events").insert({
      event_name: input.eventName.slice(0, 80),
      user_id: input.userId || null,
      path: input.path || null,
      hub_id: input.hubId || null,
      template_id: input.templateId || null,
      category: input.category || null,
      metadata: input.metadata || {},
    });
  } catch {
    // Telemetry must never break primary user flows
  }
}
