"use client";

import { useState } from "react";
import { CalendarClock, Power, RefreshCw, Server, Terminal } from "lucide-react";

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
    last_sync_at?: string | null;
    last_sync_status?: string;
    last_sync_rows?: number;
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
  const [syncing, setSyncing] = useState(false);
  const [cutoffDate, setCutoffDate] = useState(settings.auto_cutoff_date || "2027-01-26");
  const [message, setMessage] = useState<string | null>(null);
  const enabled = settings.enabled !== false;
  const remainingDays = daysUntil(cutoffDate);

  async function toggleSwitch(nextEnabled: boolean) {
    setBusy(true);
    setMessage(null);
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
    try {
      const res = await fetch("/api/admin/pipeline", { method: "POST" });
      const data = await res.json();
      if (data.gcpDisabled) {
        setMessage("GCP Kill Switch đang TẮT — không thể chạy sync.");
        return;
      }
      if (!res.ok) throw new Error(data.error || data.detail || "Không thể kích hoạt sync.");
      setMessage(`Đã kích hoạt Cloud Run Job (${data.job}). Đợi khoảng 45–60 giây rồi bấm Làm mới BI.`);
      setTimeout(onRefresh, 4000);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Lỗi kích hoạt ELT job.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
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
              Khi gạt <strong>TẮT</strong> (hoặc đến ngày tự ngắt), Cloud Scheduler{" "}
              <code className="font-mono">studyhub-elt-schedule</code> sẽ tạm dừng ngay lập tức, ELT Job tự thoát và API
              BigQuery ngưng truy vấn để đảm bảo không phát sinh chi phí ngoài ý muốn.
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
          <button
            type="button"
            disabled={syncing || !enabled}
            onClick={handleSyncNow}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Đang chạy ELT..." : "Đồng bộ ngay (Sync Now)"}</span>
          </button>
        </div>

        {message && (
          <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[var(--surface-2)] text-[var(--text)]">
            {message}
          </div>
        )}
      </div>

      {/* Infrastructure Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)] inline-flex items-center gap-1">
            <Server className="h-3.5 w-3.5 text-[var(--accent)]" /> Cloud Scheduler
          </div>
          <div className="text-base font-bold">{scheduler.state || "UNKNOWN"}</div>
          <div className="text-[11px] font-mono text-[var(--muted)]">{scheduler.schedule || "0 */6 * * *"}</div>
        </div>
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)]">Lần đồng bộ cuối</div>
          <div className="text-base font-bold uppercase">{settings.last_sync_status || "pending"}</div>
          <div className="text-[11px] text-[var(--muted)] tabular">
            {settings.last_sync_at
              ? `${new Date(settings.last_sync_at).toLocaleString("vi-VN")} · ${settings.last_sync_rows ?? 0} rows`
              : "Chưa chạy"}
          </div>
        </div>
        <div className="surface-card p-4 flex flex-col gap-1">
          <div className="text-xs font-semibold text-[var(--muted)]">Dataform Repo</div>
          <div className="text-base font-bold font-mono">studyhub-warehouse</div>
          <div className="text-[11px] text-[var(--muted)]">erudite-skill-273102 · us-central1</div>
        </div>
      </div>

      {/* Medallion Health Table */}
      <div className="surface-card p-5 flex flex-col gap-3">
        <h3 className="text-sm font-bold">Độ tươi &amp; Số dòng Medallion Warehouse (mart_pipeline_health)</h3>
        {pipelineHealth.length === 0 ? (
          <div className="text-xs text-[var(--muted)]">
            Chưa tải được dữ liệu độ tươi (có thể GCP đang tắt hoặc chưa sync).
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
          Chạy script tương tác này trên máy local sau ngày 26/01/2027 để gỡ toàn bộ Cloud Scheduler, Cloud Run, Dataform, Artifact Registry, GCS bucket và BigQuery datasets mang prefix <code className="font-mono">studyhub_*</code> (không động tới dataset cũ):
        </p>
        <pre className="rounded-xl bg-[var(--bg)] border border-[var(--border)] p-3 text-xs font-mono overflow-x-auto">
          bash /Users/dinhduy/AI/study-hub-app/gcp/scripts/teardown-gcp.sh
        </pre>
      </div>
    </div>
  );
}
