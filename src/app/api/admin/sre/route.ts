import { NextResponse } from "next/server";
import {
  callSupabaseAdminRpc,
  fetchGcpBackend,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import {
  computeBurnRate,
  computeErrorBudgetRemainingPct,
  evaluateBurnAlert,
  evaluateReleaseGate,
  SLO_AVAILABILITY_TARGET,
  SLO_ELT_FRESHNESS_HOURS,
  SLO_LATENCY_P95_TARGET_MS,
} from "@/lib/sre";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  try {
    await requireStandaloneAdmin();

    try {
      const { status, data } = await fetchGcpBackend("/v1/sre/overview");
      return NextResponse.json(data, { status });
    } catch (gcpErr) {
      // Fallback directly to Supabase SRE summary when GCP is disabled/unreachable
      if (isSupabaseConfigured() && getAdminInternalSecret()) {
        const sbSre = await callSupabaseAdminRpc<{
          totals: {
            totalRequests: number;
            errorCount: number;
            availabilityPct: number;
            p50LatencyMs: number;
            p95LatencyMs: number;
            p99LatencyMs: number;
          };
          window1h: { total: number; errors: number };
          window6h: { total: number; errors: number };
          routes: unknown[];
          recent: unknown[];
        }>("admin_sre_summary", { p_secret: getAdminInternalSecret() });

        const t = sbSre.totals || {
          totalRequests: 0,
          errorCount: 0,
          availabilityPct: 100,
          p50LatencyMs: 0,
          p95LatencyMs: 0,
          p99LatencyMs: 0,
        };
        const budget = computeErrorBudgetRemainingPct(t.totalRequests, t.errorCount);
        const burn1h = computeBurnRate(sbSre.window1h?.errors || 0, sbSre.window1h?.total || 0);
        const burn6h = computeBurnRate(sbSre.window6h?.errors || 0, sbSre.window6h?.total || 0);
        return NextResponse.json({
          gcpDisabled: true,
          gcpError: gcpErr instanceof Error ? gcpErr.message : "GCP backend unavailable",
          releaseGate: evaluateReleaseGate(budget),
          errorBudgetRemainingPct: budget,
          burnRate1h: burn1h,
          burnRate6h: burn6h,
          burnAlert: evaluateBurnAlert(burn1h, burn6h),
          slos: [
            {
              id: "availability",
              name: "Availability",
              target: `>= ${SLO_AVAILABILITY_TARGET}%`,
              current: `${t.availabilityPct}%`,
              ok: t.availabilityPct >= SLO_AVAILABILITY_TARGET,
            },
            {
              id: "latency_p95",
              name: "Latency (p95)",
              target: `<= ${SLO_LATENCY_P95_TARGET_MS} ms`,
              current: `${t.p95LatencyMs} ms`,
              ok: t.totalRequests === 0 || t.p95LatencyMs <= SLO_LATENCY_P95_TARGET_MS,
            },
            {
              id: "elt_freshness",
              name: "ELT Freshness",
              target: `<= ${SLO_ELT_FRESHNESS_HOURS} h`,
              current: "GCP OFF",
              ok: false,
            },
            {
              id: "data_quality",
              name: "Dataform Quality",
              target: "100% pass",
              current: "GCP OFF",
              ok: false,
            },
          ],
          totals: t,
          routes: sbSre.routes || [],
          recentProbes: sbSre.recent || [],
          bqSignals: [],
          loggingGuardrails: { exclusionActive: false, metrics: [] },
          runbooks: [],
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
    const { status, data } = await fetchGcpBackend("/v1/sre/probe", {
      method: "POST",
    });
    return NextResponse.json(data, { status });
  } catch (err) {
    return handleApiError(err);
  }
}
