"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface SloItem {
  id: string;
  name: string;
  target: string;
  current: string;
  ok: boolean;
}

interface RouteSignal {
  service: string;
  route: string;
  requests: number;
  errors: number;
  availabilityPct: number;
  p50Ms: number;
  p95Ms: number;
}

interface ProbeRow {
  id?: string;
  service: string;
  route: string;
  method: string;
  statusCode?: number;
  status_code?: number;
  latencyMs?: number;
  latency_ms?: number;
  isError?: boolean;
  is_error?: boolean;
  source?: string;
  createdAt?: string;
}

interface SreOverview {
  gcpDisabled?: boolean;
  releaseGate: "ALLOW_RELEASES" | "FREEZE_FEATURE_RELEASES";
  errorBudgetRemainingPct: number;
  burnRate1h: number;
  burnRate6h: number;
  burnAlert: "OK" | "WARNING" | "PAGE_URGENT" | "PAGE_CRITICAL";
  slos: SloItem[];
  totals: {
    totalRequests?: number;
    errorCount?: number;
    availabilityPct?: number;
    p50LatencyMs?: number;
    p95LatencyMs?: number;
    p99LatencyMs?: number;
  };
  routes: RouteSignal[];
  recentProbes: ProbeRow[];
  loggingGuardrails?: {
    exclusionActive?: boolean;
    exclusionName?: string;
    quotaLimit?: string;
    metrics?: Array<{ name: string; exists: boolean; description?: string }>;
  };
  runbooks?: Array<{ id: string; title: string; trigger: string; steps: string[] }>;
}

export function AdminSrePanel() {
  const [data, setData] = useState<SreOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [activeDiagram, setActiveDiagram] = useState<"architecture" | "data-modeling">("architecture");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/sre", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function runProbe() {
    setProbing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/sre", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || body.detail || "Không thể chạy probe.");
      setMessage(`Đã chạy xong ${body.inserted ?? (body.samples?.length || 0)} synthetic probes và lưu vào sre_http_metrics.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Lỗi chạy probe.");
    } finally {
      setProbing(false);
    }
  }

  const budgetPct = data?.errorBudgetRemainingPct ?? 100;
  const chartData = (data?.routes || []).map((r) => ({
    label: r.route.length > 22 ? `${r.route.slice(0, 21)}…` : r.route,
    p50Ms: Number(r.p50Ms) || 0,
    p95Ms: Number(r.p95Ms) || 0,
  }));

  return (
    <div className="flex flex-col gap-5">
      {/* Release Gate & Error Budget Banner */}
      <div
        className="surface-card p-5 flex flex-col gap-4 border-l-4"
        style={{
          borderLeftColor:
            data?.releaseGate === "FREEZE_FEATURE_RELEASES" ? "var(--danger)" : "var(--accent)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
                style={
                  data?.releaseGate === "FREEZE_FEATURE_RELEASES"
                    ? { background: "var(--danger-soft)", color: "var(--danger)" }
                    : { background: "var(--done-bg)", color: "var(--done-text)" }
                }
              >
                {data?.releaseGate === "FREEZE_FEATURE_RELEASES" ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <ShieldCheck className="h-3 w-3" />
                )}
                <span>{data?.releaseGate || "ALLOW_RELEASES"}</span>
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
                style={
                  data?.burnAlert === "OK" || !data?.burnAlert
                    ? { background: "var(--surface-2)", color: "var(--muted)" }
                    : { background: "var(--danger-soft)", color: "var(--danger)" }
                }
              >
                Burn Alert: {data?.burnAlert || "OK"}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight mt-1">
              SRE Error Budget (30 ngày) &amp; Multi-Window Burn Rate
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Burn rate 1h: <strong className="tabular">{data?.burnRate1h ?? 0}×</strong> (ngưỡng 14.4× → PAGE_CRITICAL) ·{" "}
              Burn rate 6h: <strong className="tabular">{data?.burnRate6h ?? 0}×</strong> (ngưỡng 6.0× → PAGE_URGENT)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              onClick={runProbe}
              disabled={probing}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{probing ? "Đang probe..." : "Run Live Probe"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-xs font-semibold tabular">
            <span>Error Budget còn lại (SLO Availability 99.5%)</span>
            <span>{budgetPct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <span
              className="block h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, budgetPct))}%`,
                background: budgetPct <= 20 ? "var(--danger)" : "var(--accent)",
              }}
            />
          </div>
        </div>

        {message && (
          <div className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--text)]">
            {message}
          </div>
        )}
      </div>

      {/* 4 SLO Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(data?.slos || []).map((slo) => (
          <div key={slo.id} className="surface-card p-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--muted)]">{slo.name}</span>
              {slo.ok ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--done-text)]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[var(--danger)]" />
              )}
            </div>
            <div className="text-xl font-bold tabular">{slo.current}</div>
            <div className="text-[11px] text-[var(--muted)]">Target: {slo.target}</div>
          </div>
        ))}
      </div>

      {/* Four Golden Signals Latency Chart & Probe Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
              <Gauge className="h-4 w-4 text-[var(--accent)]" />
              <span>Độ trễ p50 / p95 theo Route (ms)</span>
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Traffic: {data?.totals?.totalRequests ?? 0} requests · Errors: {data?.totals?.errorCount ?? 0} · p99: {data?.totals?.p99LatencyMs ?? 0} ms
            </p>
          </div>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[var(--muted)]">
              Chưa có mẫu probe — bấm &quot;Run Live Probe&quot; ở trên để đo ngay.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted)" }} />
                  <YAxis type="category" dataKey="label" width={130} tick={{ fontSize: 10.5, fill: "var(--muted)" }} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="p50Ms" name="p50 (ms)" fill="#0F766E" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="p95Ms" name="p95 (ms)" fill="#4B8CF5" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card p-5 flex flex-col gap-3">
          <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-[var(--accent)]" />
            <span>Recent Probes &amp; API SLIs</span>
          </h3>
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                  <th className="py-1.5 pr-2">Route</th>
                  <th className="py-1.5 px-2">Status</th>
                  <th className="py-1.5 px-2 text-right">Latency</th>
                  <th className="py-1.5 pl-2 text-right">Src</th>
                </tr>
              </thead>
              <tbody>
                {(data?.recentProbes || []).slice(0, 18).map((p, idx) => {
                  const status = p.statusCode ?? p.status_code ?? 200;
                  const ms = p.latencyMs ?? p.latency_ms ?? 0;
                  const err = Boolean(p.isError ?? p.is_error ?? status >= 500);
                  return (
                    <tr key={p.id || idx} className="border-b border-[var(--border)] last:border-none">
                      <td className="py-1.5 pr-2 truncate max-w-[180px]" title={`${p.service} ${p.route}`}>
                        {p.route}
                      </td>
                      <td className="py-1.5 px-2 font-bold" style={{ color: err ? "var(--danger)" : "var(--done-text)" }}>
                        {status}
                      </td>
                      <td className="py-1.5 px-2 text-right tabular">{ms} ms</td>
                      <td className="py-1.5 pl-2 text-right text-[var(--muted)]">{p.source || "probe"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Cloud Logging FinOps Guardrails & Runbooks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <h3 className="text-sm font-bold">GCP Cloud Logging Guardrails ($0 Always-Free)</h3>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-mono font-bold">
                {data?.loggingGuardrails?.exclusionName || "studyhub-drop-health-chatter"}
              </div>
              <div className="text-[11px] text-[var(--muted)]">
                Loại bỏ log 200 OK `/health` để giữ quota dưới {data?.loggingGuardrails?.quotaLimit || "50 GiB/mo"}
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase shrink-0"
              style={
                data?.loggingGuardrails?.exclusionActive
                  ? { background: "var(--done-bg)", color: "var(--done-text)" }
                  : { background: "var(--surface-2)", color: "var(--muted)" }
              }
            >
              {data?.loggingGuardrails?.exclusionActive ? "Active" : "Inactive"}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {(data?.loggingGuardrails?.metrics || []).map((m) => (
              <div key={m.name} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-mono font-bold truncate">{m.name}</div>
                  {m.description && <div className="text-[11px] text-[var(--muted)] truncate">{m.description}</div>}
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase shrink-0"
                  style={
                    m.exists
                      ? { background: "var(--done-bg)", color: "var(--done-text)" }
                      : { background: "var(--danger-soft)", color: "var(--danger)" }
                  }
                >
                  {m.exists ? "OK" : "Missing"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col gap-2.5">
          <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" />
            <span>Actionable Runbooks</span>
          </h3>
          {(data?.runbooks || []).map((rb, i) => (
            <details key={rb.id} open={i === 0} className="clean-accordion rounded-xl border border-[var(--border)] bg-[var(--bg)] overflow-hidden">
              <summary className="px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 cursor-pointer">
                <span>
                  <code className="text-[var(--accent)] mr-1.5">{rb.id}</code>
                  {rb.title}
                </span>
              </summary>
              <div className="px-3.5 pb-3 pt-1.5 border-t border-[var(--border)] text-xs text-[var(--muted)] flex flex-col gap-1.5">
                <div>
                  <strong className="text-[var(--text)]">Trigger:</strong> {rb.trigger}
                </div>
                <ol className="list-decimal pl-4 flex flex-col gap-1">
                  {rb.steps.map((s, sIdx) => (
                    <li key={sIdx}>{s}</li>
                  ))}
                </ol>
              </div>
            </details>
          ))}
        </div>
      </div>

      {/* Embedded Interactive Diagrams */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Interactive System Architecture &amp; Data Modeling Diagrams</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              {activeDiagram === "architecture"
                ? "Sơ đồ kiến trúc GCP & SRE tương tác (có nút Pause/Play Flow Animation)."
                : "Sơ đồ Data Modeling chuẩn Kimball Star Schema ERD (Crow's Foot 1:N) & Medallion Lineage tương tác."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveDiagram("architecture")}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  activeDiagram === "architecture"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                System &amp; SRE Architecture
              </button>
              <button
                type="button"
                onClick={() => setActiveDiagram("data-modeling")}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  activeDiagram === "data-modeling"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                Data Modeling (Star Schema &amp; Medallion)
              </button>
            </div>
            <a
              href={activeDiagram === "architecture" ? "/architecture-diagram.html" : "/data-modeling-diagram.html"}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <span>Mở toàn màn hình</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div className="w-full rounded-xl overflow-hidden border border-[var(--border)] bg-white">
          <iframe
            src={activeDiagram === "architecture" ? "/architecture-diagram.html" : "/data-modeling-diagram.html"}
            title={
              activeDiagram === "architecture"
                ? "Study Hub Studio GCP & SRE Architecture Diagram"
                : "Study Hub Studio Data Modeling Diagram"
            }
            className="w-full h-[680px] border-0"
          />
        </div>
      </div>
    </div>
  );
}
