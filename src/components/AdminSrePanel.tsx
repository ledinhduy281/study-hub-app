"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Maximize2,
  Play,
  RefreshCw,
  ShieldCheck,
  X,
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
  const [fullscreenDiagram, setFullscreenDiagram] = useState<"architecture" | "data-modeling" | null>(null);
  const [archHeight, setArchHeight] = useState<number | null>(null);
  const [dmHeight, setDmHeight] = useState<number>(920);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string; diagram?: string; height?: number } | null;
      if (!payload || payload.type !== "studyhub-diagram-height") return;
      const h = Number(payload.height);
      if (!Number.isFinite(h) || h < 200 || h > 4000) return;
      if (payload.diagram === "architecture") setArchHeight(h);
      if (payload.diagram === "data-modeling") setDmHeight(h);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!fullscreenDiagram) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setFullscreenDiagram(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenDiagram]);

  function syncIframeHeight(
    iframe: HTMLIFrameElement | null,
    diagram: "architecture" | "data-modeling"
  ) {
    try {
      const h = iframe?.contentDocument?.documentElement?.scrollHeight;
      if (h && h > 200 && h < 4000) {
        if (diagram === "architecture") setArchHeight(Math.ceil(h));
        else setDmHeight(Math.ceil(h));
      }
    } catch {
      // Cross-origin guard; postMessage handles dynamic resize.
    }
  }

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

      {/* Embedded Diagram 1: GCP & SRE Reference Architecture (zero-scroll full height) */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">GCP Data Engineering &amp; SRE Reference Architecture Diagram</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Sơ đồ kiến trúc tương tác (Pause/Play Flow Animation) hiển thị trọn vẹn không cần cuộn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreenDiagram("architecture")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href="/architecture-diagram.html"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <span>Mở tab mới</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div
          className={`w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[#f8f9fa] ${
            archHeight ? "" : "aspect-[1560/1164]"
          }`}
          style={archHeight ? { height: `${archHeight}px` } : undefined}
        >
          <iframe
            src="/architecture-diagram.html?embed=1"
            title="Study Hub Studio GCP & SRE Architecture Diagram"
            scrolling="no"
            onLoad={(e) => syncIframeHeight(e.currentTarget, "architecture")}
            className="w-full h-full border-0 block"
          />
        </div>
      </div>

      {/* Embedded Diagram 2: Data Modeling (Kimball Star Schema & Medallion Lineage, zero-scroll full height) */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Data Modeling Diagram — Kimball Star Schema &amp; Medallion Lineage</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              29 file Dataform SQLX · 12 Bronze → 12 Silver → 4 Dimensions × 4 Facts (Crow&apos;s Foot 1:N) → 5 BI/SRE Marts + 2 Assertions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFullscreenDiagram("data-modeling")}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Toàn màn hình</span>
            </button>
            <a
              href="/data-modeling-diagram.html"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <span>Mở tab mới</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        <div
          className="w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[#f8fafc]"
          style={{ height: `${dmHeight}px` }}
        >
          <iframe
            src="/data-modeling-diagram.html?embed=1"
            title="Study Hub Studio Data Modeling Diagram"
            scrolling="no"
            onLoad={(e) => syncIframeHeight(e.currentTarget, "data-modeling")}
            className="w-full h-full border-0 block"
          />
        </div>
      </div>

      {/* Zero-scroll Fullscreen Diagram Modal */}
      {fullscreenDiagram && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4 flex flex-col gap-2"
          role="dialog"
          aria-modal="true"
          aria-label={
            fullscreenDiagram === "architecture"
              ? "GCP & SRE Architecture Diagram"
              : "Data Modeling Diagram"
          }
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-900/90 text-white border border-white/10">
            <span className="text-xs sm:text-sm font-semibold truncate">
              {fullscreenDiagram === "architecture"
                ? "GCP Data Engineering & SRE Reference Architecture Diagram"
                : "Data Modeling — Kimball Star Schema & Medallion Lineage"}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={
                  fullscreenDiagram === "architecture"
                    ? "/architecture-diagram.html"
                    : "/data-modeling-diagram.html"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-medium text-white"
              >
                <span>Mở tab mới</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setFullscreenDiagram(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Đóng (ESC)</span>
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-white shadow-2xl">
            <iframe
              src={
                fullscreenDiagram === "architecture"
                  ? "/architecture-diagram.html"
                  : "/data-modeling-diagram.html"
              }
              title={
                fullscreenDiagram === "architecture"
                  ? "Fullscreen GCP & SRE Architecture Diagram"
                  : "Fullscreen Data Modeling Diagram"
              }
              scrolling="no"
              className="w-full h-full border-0 block"
            />
          </div>
        </div>
      )}
    </div>
  );
}
