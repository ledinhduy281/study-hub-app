"use client";

import { useState } from "react";
import { CalendarClock, Cloud, Database, ExternalLink, Power, RefreshCw, Server, Terminal } from "lucide-react";

interface PipelineHealthRow {
  layer: string;
  table_name: string;
  row_count: number;
  last_updated_at: string | null;
}

interface SwitchProps {
  settings: {
    enabled?: boolean;
    auto_cutoff_date?: string;
    dwh_provider?: "gcp" | "zero_cost";
    last_sync_at?: string | null;
    last_sync_status?: string;
    last_sync_rows?: number;
    zero_cost_last_sync_at?: string | null;
    zero_cost_last_sync_status?: string;
    zero_cost_last_sync_rows?: number;
  };
  scheduler: {
    exists?: boolean;
    state?: string;
    schedule?: string;
    lastAttemptTime?: string | null;
  };
  pipelineHealth: PipelineHealthRow[];
  onRefresh: () => void;
}

function daysUntil(iso: string): number {
  const target = new Date(`${iso}T00:00:00Z`).getTime();
  const now = Date.now();
  return Math.max(0, Math.ceil((target - now) / (1000 * 60 * 60 * 24)));
}

export function AdminGcpSwitch({ settings, scheduler, pipelineHealth, onRefresh }: SwitchProps) {
  const [busy, setBusy] = useState(false);
  const [switchingProvider, setSwitchingProvider] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cutoffDate, setCutoffDate] = useState(settings.auto_cutoff_date || "2027-01-26");
  const [message, setMessage] = useState<string | null>(null);
  const [workflowUrl, setWorkflowUrl] = useState<string | null>(null);
  const enabled = settings.enabled !== false;
  const activeProvider: "gcp" | "zero_cost" =
    settings.dwh_provider === "zero_cost" ? "zero_cost" : "gcp";
  const remainingDays = daysUntil(cutoffDate);

  async function switchProvider(nextProvider: "gcp" | "zero_cost") {
    if (nextProvider === activeProvider) return;
    setSwitchingProvider(true);
    setMessage(null);
    setWorkflowUrl(null);
    try {
      const res = await fetch("/api/admin/kill-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dwhProvider: nextProvider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể chuyển đổi nguồn DWH.");
      setMessage(
        nextProvider === "zero_cost"
          ? "Đã chuyển sang Zero-Cost DuckDB + dbt-duckdb ($0/tháng mãi mãi). Analytics BI, SQL Workbench và SRE đã đổi nguồn ngay lập tức."
          : "Đã chuyển về GCP BigQuery + Dataform (dùng để chạy Dual-Run đến 26/01/2027)."
      );
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setSwitchingProvider(false);
    }
  }

  async function toggleSwitch(nextEnabled: boolean) {
    setBusy(true);
    setMessage(null);
    setWorkflowUrl(null);
    try {
      const res = await fetch("/api/admin/kill-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled, autoCutoffDate: cutoffDate }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể đổi trạng thái công tắc.");
      setMessage(
        nextEnabled
          ? "Đã BẬT lại GCP Pipeline & Cloud Scheduler."
          : "Đã TẮT GCP Pipeline & tạm dừng Cloud Scheduler thành công (0 chi phí chạy nền)."
      );
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setMessage(null);
    setWorkflowUrl(null);
    try {
      const res = await fetch("/api/admin/pipeline", { method: "POST" });
      const data = await res.json();
      if (data.workflowUrl) setWorkflowUrl(data.workflowUrl);
      if (data.manualRequired) {
        setMessage(data.message || "Hãy bấm Run workflow trực tiếp trên GitHub Actions.");
        return;
      }
      if (data.gcpDisabled) {
        setMessage("GCP Kill Switch đang TẮT — không thể chạy sync GCP.");
        return;
      }
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || data.detail || data.message || "Không thể kích hoạt sync.");
      }
      setMessage(
        data.message ||
          `Đã kích hoạt pipeline (${data.job}). Đợi khoảng 45–90 giây rồi bấm Làm mới BI.`
      );
      setTimeout(onRefresh, 4000);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Lỗi kích hoạt ELT job.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Dual-Run Provider Switcher Card */}
      <div className="surface-card p-6 flex flex-col gap-4 border-l-4" style={{ borderLeftColor: "var(--accent)" }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1 max-w-2xl">
            <span
              className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              <Database className="h-3 w-3" />
              <span>Dual-Run DWH Switcher (01/01 → 26/01/2027)</span>
            </span>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Nguồn Data Warehouse đang hoạt động
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
              Chuyển đổi tức thì không cần redeploy giữa <strong>GCP BigQuery</strong> (Free Trial) và{" "}
              <strong>Zero-Cost DuckDB + dbt-duckdb</strong> ($0 mãi mãi trên GitHub Actions + Supabase private store).
            </p>
          </div>
          <button
            type="button"
            disabled={syncing || (activeProvider === "gcp" && !enabled)}
            onClick={handleSyncNow}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>
              {syncing
                ? "Đang chạy ELT..."
                : activeProvider === "zero_cost"
                ? "Sync DuckDB/dbt"
                : "Sync GCP ngay"}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={switchingProvider}
            onClick={() => switchProvider("gcp")}
            className={`text-left rounded-2xl p-4 border-2 transition cursor-pointer disabled:opacity-60 ${
              activeProvider === "gcp"
                ? "border-[var(--accent)] bg-[var(--accent-soft)]/40"
                : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]/60"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                <Cloud className="h-4 w-4 text-[var(--accent)]" />
                GCP BigQuery + Dataform
              </span>
              {activeProvider === "gcp" && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-[var(--accent)] text-white">
                  Đang dùng
                </span>
              )}
            </div>
            <div className="text-[11.5px] text-[var(--muted)] mt-1.5">
              Free Trial đến {cutoffDate} · {settings.last_sync_at ? `Sync: ${new Date(settings.last_sync_at).toLocaleString("vi-VN")} (${settings.last_sync_rows ?? 0} rows)` : "Chưa sync"}
            </div>
          </button>

          <button
            type="button"
            disabled={switchingProvider}
            onClick={() => switchProvider("zero_cost")}
            className={`text-left rounded-2xl p-4 border-2 transition cursor-pointer disabled:opacity-60 ${
              activeProvider === "zero_cost"
                ? "border-[var(--accent)] bg-[var(--accent-soft)]/40"
                : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]/60"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                <Database className="h-4 w-4 text-[var(--accent)]" />
                Zero-Cost DuckDB + dbt ($0)
              </span>
              {activeProvider === "zero_cost" && (
                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-[var(--accent)] text-white">
                  Đang dùng
                </span>
              )}
            </div>
            <div className="text-[11.5px] text-[var(--muted)] mt-1.5">
              $0 mãi mãi · Cohort + RFM + ABC + Audit ·{" "}
              {settings.zero_cost_last_sync_at
                ? `Sync: ${new Date(settings.zero_cost_last_sync_at).toLocaleString("vi-VN")} (${settings.zero_cost_last_sync_rows ?? 0} rows)`
                : "Chưa có snapshot"}
            </div>
          </button>
        </div>

        {message && (
          <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[var(--surface-2)] text-[var(--text)] flex flex-wrap items-center justify-between gap-2">
            <span>{message}</span>
            {workflowUrl && (
              <a
                href={workflowUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold hover:underline"
              >
                Mở GitHub Actions <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Main Kill Switch Card */}
      <div
        className="surface-card p-6 flex flex-col gap-4 border-l-4"
        style={{ borderLeftColor: enabled ? "var(--accent)" : "var(--danger)" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <span
              className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
              style={
                enabled
                  ? { background: "var(--done-bg)", color: "var(--done-text)" }
                  : { background: "var(--danger-soft)", color: "var(--danger)" }
              }
            >
              <Power className="h-3 w-3" />
              <span>{enabled ? "GCP Pipeline đang BẬT" : "GCP Pipeline đã TẮT"}</span>
            </span>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              Công tắc tắt GCP Free Trial ({cutoffDate})
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
              Vào ngày 26/01/2027: chuyển switcher bên trên sang <strong>Zero-Cost DuckDB</strong>, sau đó gạt{" "}
              <strong>TẮT GCP</strong> để dừng Cloud Scheduler <code className="font-mono">studyhub-elt-schedule</code> và chặn truy vấn BigQuery.
            </p>
          </div>

          <div className="surface-card p-3.5 text-center min-w-[140px]" style={{ background: "var(--bg)" }}>
            <div className="text-[11px] font-semibold text-[var(--muted)] inline-flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> Còn lại
            </div>
            <div className="text-2xl font-bold tabular mt-0.5">{remainingDays} ngày</div>
            <div className="text-[11px] text-[var(--muted)] tabular">{cutoffDate}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-[var(--border)]">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Ngày tự ngắt (UTC)
            <input
              type="date"
              value={cutoffDate}
              onChange={(e) => setCutoffDate(e.target.value)}
              className="input-field py-1.5 text-xs"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => toggleSwitch(!enabled)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
            style={
              enabled
                ? { background: "var(--danger)", color: "#fff" }
                : { background: "var(--accent)", color: "var(--accent-text)" }
            }
          >
            <Power className="h-4 w-4" />
            <span>{busy ? "Đang cập nhật..." : enabled ? "TẮT toàn bộ GCP ngay" : "BẬT lại GCP Pipeline"}</span>
          </button>
        </div>
      </div>

      {/* Infrastructure Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)] inline-flex items-center gap-1">
            <Server className="h-3.5 w-3.5 text-[var(--accent)]" /> Cloud Scheduler (GCP)
          </div>
          <div className="text-base font-bold">{scheduler.state || "UNKNOWN"}</div>
          <div className="text-[11px] font-mono text-[var(--muted)]">{scheduler.schedule || "0 */6 * * *"}</div>
        </div>
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)]">Zero-Cost ELT (GitHub Actions)</div>
          <div className="text-base font-bold uppercase">
            {settings.zero_cost_last_sync_status || "pending"}
          </div>
          <div className="text-[11px] text-[var(--muted)] tabular">
            {settings.zero_cost_last_sync_at
              ? `${new Date(settings.zero_cost_last_sync_at).toLocaleString("vi-VN")} · ${settings.zero_cost_last_sync_rows ?? 0} rows`
              : "Chưa chạy"}
          </div>
        </div>
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)]">dbt Project</div>
          <div className="text-base font-bold font-mono">studyhub_dwh</div>
          <div className="text-[11px] text-[var(--muted)]">cron 15 */6 * * * · DuckDB + Parquet</div>
        </div>
      </div>

      {/* Medallion Health Table */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <h3 className="text-sm font-bold">
          Độ tươi &amp; Số dòng Medallion Warehouse ({activeProvider === "zero_cost" ? "gold.mart_pipeline_health" : "mart_pipeline_health"})
        </h3>
        {pipelineHealth.length === 0 ? (
          <div className="text-xs text-[var(--muted)]">
            Chưa tải được dữ liệu độ tươi (có thể nguồn DWH đang tắt hoặc chưa sync).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)] uppercase">
                  <th className="py-2 pr-3">Layer</th>
                  <th className="py-2 px-3">Table</th>
                  <th className="py-2 px-3 text-right">Rows</th>
                  <th className="py-2 pl-3 text-right">Last Updated</th>
                </tr>
              </thead>
              <tbody>
                {pipelineHealth.map((r) => (
                  <tr key={`${r.layer}-${r.table_name}`} className="border-b border-[var(--border)] last:border-none">
                    <td className="py-2 pr-3 uppercase font-bold text-[var(--accent)]">{r.layer}</td>
                    <td className="py-2 px-3 font-mono">{r.table_name}</td>
                    <td className="py-2 px-3 text-right tabular font-semibold">{r.row_count}</td>
                    <td className="py-2 pl-3 text-right tabular text-[var(--muted)]">
                      {r.last_updated_at ? new Date(r.last_updated_at).toLocaleString("vi-VN") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Teardown Script Card */}
      <div className="surface-card p-5 flex flex-col gap-2">
        <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
          <Terminal className="h-4 w-4 text-[var(--accent)]" />
          <span>Xoá sạch tài nguyên sau khi hết Free Trial (tuỳ chọn)</span>
        </h3>
        <p className="text-xs text-[var(--muted)]">
          Chạy script tương tác này trên máy local sau ngày 26/01/2027 để gỡ toàn bộ Cloud Scheduler, Cloud Run, Dataform, Artifact Registry, GCS bucket và BigQuery datasets mang prefix <code className="font-mono">studyhub_*</code>:
        </p>
        <pre className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 text-xs font-mono overflow-x-auto">
          bash /Users/dinhduy/AI/study-hub-app/gcp/scripts/teardown-gcp.sh
        </pre>
      </div>
    </div>
  );
}
