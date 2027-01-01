import { callSupabaseAdminRpc, getAdminInternalSecret } from "@/lib/auth/admin-session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  computeBurnRate,
  computeErrorBudgetRemainingPct,
  evaluateBurnAlert,
  evaluateReleaseGate,
  SLO_AVAILABILITY_TARGET,
  SLO_ELT_FRESHNESS_HOURS,
  SLO_LATENCY_P95_TARGET_MS,
} from "@/lib/sre";

export type DwhProvider = "gcp" | "zero_cost";

export interface DwhSettings {
  enabled?: boolean;
  auto_cutoff_date?: string;
  dwh_provider?: DwhProvider;
  provider_updated_at?: string | null;
  last_sync_at?: string | null;
  last_sync_status?: string;
  last_sync_rows?: number;
  zero_cost_last_sync_at?: string | null;
  zero_cost_last_sync_status?: string;
  zero_cost_last_sync_rows?: number;
  zero_cost_details?: Record<string, unknown>;
}

const DEFAULT_SETTINGS: DwhSettings = {
  enabled: true,
  auto_cutoff_date: "2027-01-26",
  dwh_provider: "gcp",
};

const APP_PUBLIC_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://study-hub-app-by-ktane.vercel.app"
).replace(/\/+$/, "");

const ZERO_COST_WORKFLOW_URL =
  "https://github.com/ledinhduy281/study-hub-app/actions/workflows/dwh-elt.yml";

export async function getActiveDwhProvider(): Promise<{
  provider: DwhProvider;
  settings: DwhSettings;
}> {
  if (!isSupabaseConfigured() || !getAdminInternalSecret()) {
    return { provider: "gcp", settings: { ...DEFAULT_SETTINGS } };
  }
  try {
    const raw = await callSupabaseAdminRpc<DwhSettings>("admin_get_settings", {
      p_secret: getAdminInternalSecret(),
    });
    const settings: DwhSettings = { ...DEFAULT_SETTINGS, ...(raw || {}) };
    const provider: DwhProvider = settings.dwh_provider === "zero_cost" ? "zero_cost" : "gcp";
    return { provider, settings };
  } catch {
    return { provider: "gcp", settings: { ...DEFAULT_SETTINGS } };
  }
}

interface JsonArtifactResponse<T = Record<string, unknown>> {
  key: string;
  version_sha: string;
  byte_size: number;
  updated_at: string;
  payload_json: T;
}

export async function getZeroCostDashboard(settingsOverride?: DwhSettings) {
  const settings = settingsOverride || (await getActiveDwhProvider()).settings;
  const secret = getAdminInternalSecret();
  if (!isSupabaseConfigured() || !secret) {
    return {
      provider: "zero_cost" as const,
      gcpDisabled: false,
      snapshotMissing: true,
      settings,
      error: "Supabase hoặc ADMIN_INTERNAL_SECRET chưa được cấu hình.",
    };
  }
  const artifact = await callSupabaseAdminRpc<JsonArtifactResponse | null>("admin_dwh_get_json", {
    p_secret: secret,
    p_key: "dashboard_snapshot",
  });
  if (!artifact || !artifact.payload_json) {
    return {
      provider: "zero_cost" as const,
      gcpDisabled: false,
      snapshotMissing: true,
      settings,
      error: "Chưa có snapshot Zero-Cost DWH. Hãy chạy workflow dwh-elt.yml trên GitHub Actions.",
    };
  }
  return {
    ...artifact.payload_json,
    provider: "zero_cost" as const,
    artifactVersion: artifact.version_sha,
    artifactUpdatedAt: artifact.updated_at,
    settings,
  };
}

export async function getZeroCostSqlSchema() {
  const secret = getAdminInternalSecret();
  if (!isSupabaseConfigured() || !secret) {
    return { provider: "zero_cost" as const, project: "studyhub_dwh", datasets: [] };
  }
  const artifact = await callSupabaseAdminRpc<JsonArtifactResponse | null>("admin_dwh_get_json", {
    p_secret: secret,
    p_key: "sql_schema",
  });
  if (!artifact || !artifact.payload_json) {
    return {
      provider: "zero_cost" as const,
      project: "studyhub_dwh",
      snapshotMissing: true,
      datasets: [],
    };
  }
  return {
    ...artifact.payload_json,
    provider: "zero_cost" as const,
    artifactVersion: artifact.version_sha,
    artifactUpdatedAt: artifact.updated_at,
  };
}

export async function getZeroCostSreOverview(settingsOverride?: DwhSettings) {
  const settings = settingsOverride || (await getActiveDwhProvider()).settings;
  const secret = getAdminInternalSecret();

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
  }>("admin_sre_summary", { p_secret: secret });

  const t = sbSre?.totals || {
    totalRequests: 0,
    errorCount: 0,
    availabilityPct: 100,
    p50LatencyMs: 0,
    p95LatencyMs: 0,
    p99LatencyMs: 0,
  };
  const budget = computeErrorBudgetRemainingPct(t.totalRequests, t.errorCount);
  const burn1h = computeBurnRate(sbSre?.window1h?.errors || 0, sbSre?.window1h?.total || 0);
  const burn6h = computeBurnRate(sbSre?.window6h?.errors || 0, sbSre?.window6h?.total || 0);

  let freshnessHours: number | null = null;
  if (settings.zero_cost_last_sync_at) {
    const ts = new Date(settings.zero_cost_last_sync_at).getTime();
    if (Number.isFinite(ts)) {
      freshnessHours = Math.round(((Date.now() - ts) / 3_600_000) * 100) / 100;
    }
  }

  let bqSignals: unknown[] = [];
  let dbtSummary: { testsPassed?: number; testsFailed?: number; totalTests?: number } | null = null;
  try {
    const snap = await callSupabaseAdminRpc<JsonArtifactResponse<{
      sreSignals?: unknown[];
      dbtLineageSummary?: { testsPassed?: number; testsFailed?: number; totalTests?: number };
    }> | null>("admin_dwh_get_json", {
      p_secret: secret,
      p_key: "dashboard_snapshot",
    });
    bqSignals = snap?.payload_json?.sreSignals || [];
    dbtSummary = snap?.payload_json?.dbtLineageSummary || null;
  } catch {
    // Non-fatal fallback
  }

  const dbtTestsOk =
    dbtSummary && (dbtSummary.totalTests || 0) > 0
      ? (dbtSummary.testsFailed || 0) === 0
      : settings.zero_cost_last_sync_status === "succeeded";

  const dbtLabel =
    dbtSummary && (dbtSummary.totalTests || 0) > 0
      ? `${dbtSummary.testsPassed ?? 0}/${dbtSummary.totalTests} pass`
      : String(settings.zero_cost_last_sync_status || "PENDING").toUpperCase();

  return {
    provider: "zero_cost" as const,
    gcpDisabled: false,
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
        name: "ELT Freshness (GHA)",
        target: `<= ${SLO_ELT_FRESHNESS_HOURS} h`,
        current: freshnessHours !== null ? `${freshnessHours} h` : "Pending",
        ok: freshnessHours !== null && freshnessHours <= SLO_ELT_FRESHNESS_HOURS,
      },
      {
        id: "data_quality",
        name: "dbt Quality & Audit",
        target: "100% pass",
        current: dbtLabel,
        ok: dbtTestsOk,
      },
    ],
    totals: t,
    routes: sbSre?.routes || [],
    recentProbes: sbSre?.recent || [],
    bqSignals,
    loggingGuardrails: { exclusionActive: true, metrics: [] },
    settings,
    runbooks: [
      {
        id: "rb-zero-cost-sync",
        title: "Zero-Cost DWH Sync trễ > 6h",
        trigger: "ELT Freshness > 6 h",
        steps: [
          "Mở tab Actions -> Zero-Cost DWH ELT (DuckDB + dbt) trên GitHub.",
          "Kiểm tra step failing (ingest.py / dbt build / publish.py).",
          "Bấm Run workflow để đồng bộ lại và xác nhận reconciliation audit = PASS.",
        ],
      },
      {
        id: "rb-slo-burn",
        title: "Availability Burn Rate cao",
        trigger: "1h burn >= 14.4x hoặc 6h burn >= 6x",
        steps: [
          "Kiểm tra route đang trả 5xx trong bảng Route Latency bên trên.",
          "Xem Runtime Logs của Vercel project tại region sin1.",
          "Nếu lỗi do deploy mới, thực hiện rollback trên Vercel Dashboard.",
        ],
      },
    ],
  };
}

export async function runZeroCostSreProbe() {
  const routes = [
    "/",
    "/api/health",
    "/templates",
    "/templates/noi-khoa-guideline-30-ngay",
    "/login",
  ];
  const samples = await Promise.all(
    routes.map(async (route) => {
      const started = performance.now();
      try {
        const res = await fetch(`${APP_PUBLIC_URL}${route}`, {
          method: "GET",
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        });
        const latency = Math.round(performance.now() - started);
        return {
          service: "vercel-app",
          route,
          method: "GET",
          status_code: res.status,
          latency_ms: latency,
          is_error: res.status >= 500,
          source: "probe",
        };
      } catch {
        const latency = Math.round(performance.now() - started);
        return {
          service: "vercel-app",
          route,
          method: "GET",
          status_code: 0,
          latency_ms: latency,
          is_error: true,
          source: "probe",
        };
      }
    })
  );

  if (isSupabaseConfigured() && getAdminInternalSecret()) {
    await callSupabaseAdminRpc("admin_record_sre_probe", {
      p_secret: getAdminInternalSecret(),
      p_samples: samples,
    });
  }
  return { ok: true, provider: "zero_cost", probed: samples.length, samples };
}

export async function triggerZeroCostSync() {
  const ghToken = process.env.GITHUB_ACTIONS_TOKEN || "";
  if (!ghToken) {
    return {
      ok: false,
      provider: "zero_cost",
      manualRequired: true,
      workflowUrl: ZERO_COST_WORKFLOW_URL,
      message:
        "GitHub Actions tự chạy mỗi 6 giờ. Để kích hoạt thủ công từ /admin, thêm env GITHUB_ACTIONS_TOKEN (scope: actions:write) hoặc bấm 'Run workflow' trực tiếp trên GitHub.",
    };
  }
  const resp = await fetch(
    "https://api.github.com/repos/ledinhduy281/study-hub-app/actions/workflows/dwh-elt.yml/dispatches",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: "main" }),
    }
  );
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    return {
      ok: false,
      provider: "zero_cost",
      workflowUrl: ZERO_COST_WORKFLOW_URL,
      error: `GitHub dispatch failed (${resp.status}): ${errText.slice(0, 200)}`,
    };
  }
  return {
    ok: true,
    provider: "zero_cost",
    job: "dwh-elt.yml",
    workflowUrl: ZERO_COST_WORKFLOW_URL,
    message: "Đã kích hoạt GitHub Actions ELT (DuckDB + dbt). Chờ khoảng 60–90 giây rồi bấm Làm mới BI.",
  };
}
