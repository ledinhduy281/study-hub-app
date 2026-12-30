import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const SLO_AVAILABILITY_TARGET = 99.5;
export const SLO_LATENCY_P95_TARGET_MS = 400;
export const SLO_ELT_FRESHNESS_HOURS = 6;

export type BurnAlertLevel = "OK" | "WARNING" | "PAGE_URGENT" | "PAGE_CRITICAL";

export function computeErrorBudgetRemainingPct(
  totalRequests: number,
  errorCount: number,
  availabilityTargetPct = SLO_AVAILABILITY_TARGET
): number {
  if (totalRequests <= 0) return 100;
  const allowedErrorPct = Math.max(0.0001, 100 - availabilityTargetPct);
  const observedErrorPct = (errorCount / totalRequests) * 100;
  return Math.max(0, Math.round((1 - observedErrorPct / allowedErrorPct) * 1000) / 10);
}

export function computeBurnRate(
  errors: number,
  total: number,
  availabilityTargetPct = SLO_AVAILABILITY_TARGET
): number {
  if (total <= 0) return 0;
  const allowed = Math.max(0.0001, (100 - availabilityTargetPct) / 100);
  const observed = errors / total;
  return Math.round((observed / allowed) * 100) / 100;
}

export function evaluateBurnAlert(burn1h: number, burn6h: number): BurnAlertLevel {
  if (burn1h >= 14.4) return "PAGE_CRITICAL";
  if (burn6h >= 6.0) return "PAGE_URGENT";
  if (burn1h >= 2.0 || burn6h >= 2.0) return "WARNING";
  return "OK";
}

export function evaluateReleaseGate(
  errorBudgetRemainingPct: number
): "ALLOW_RELEASES" | "FREEZE_FEATURE_RELEASES" {
  return errorBudgetRemainingPct <= 0 ? "FREEZE_FEATURE_RELEASES" : "ALLOW_RELEASES";
}

/**
 * Non-blocking HTTP SLI metric writer -> Supabase public.sre_http_metrics.
 */
export async function recordSreMetric(input: {
  service?: string;
  route: string;
  method?: string;
  statusCode: number;
  latencyMs: number;
  source?: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.from("sre_http_metrics").insert({
      service: (input.service || "vercel-app").slice(0, 60),
      route: input.route.slice(0, 120),
      method: (input.method || "GET").slice(0, 12),
      status_code: input.statusCode,
      latency_ms: Math.max(0, Math.round(input.latencyMs)),
      is_error: input.statusCode >= 500,
      source: (input.source || "app").slice(0, 24),
    });
  } catch {
    // Observability must never interrupt user requests
  }
}
