"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { getCategoryLabel } from "@/lib/categories";
import { useLang } from "@/components/LanguageProvider";

export interface AnalyticsPayload {
  provider?: "gcp" | "zero_cost";
  gcpDisabled?: boolean;
  gcpError?: string;
  snapshotMissing?: boolean;
  error?: string;
  settings?: {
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
  totals?: {
    total_users?: number;
    total_hubs?: number;
    total_templates?: number;
    total_template_uses?: number;
    total_tasks?: number;
    done_tasks?: number;
    total_hours?: number;
    done_hours?: number;
    total_events?: number;
  };
  dailyKpis?: Array<{
    metric_date: string;
    new_users: number;
    new_hubs: number;
    total_events: number;
    planned_hours: number;
    completed_hours: number;
    rolling_7d_events: number;
    is_complete?: number;
  }>;
  categories?: Array<{
    category: string;
    hub_count: number;
    self_study_count: number;
    exam_prep_count: number;
    template_count: number;
    template_uses: number;
    total_hours: number;
    done_hours: number;
    completion_pct: number | null;
    abc_class?: string;
  }>;
  planModes?: Array<{ plan_mode: string; count: number; total_hours: number }>;
  templateModes?: Array<{ plan_mode: string; count: number; uses: number }>;
  users?: Array<{
    user_id: string;
    display_name: string;
    email?: string;
    email_domain?: string;
    role: string;
    hub_count: number;
    done_hours: number;
    total_hours: number;
    event_count: number;
    days_since_active: number;
    segment?: string;
    r_score?: number;
    f_score?: number;
    m_score?: number;
  }>;
  learnerSegments?: Array<{
    user_id: string;
    display_name: string;
    email_domain?: string;
    role: string;
    segment?: string;
    r_score?: number;
    f_score?: number;
    m_score?: number;
    done_hours: number;
    event_count: number;
  }>;
  cohortRetention?: Array<{
    cohort_week: string;
    cohort_label: string;
    weeks_since: number;
    period_label: string;
    active_learners: number;
    cohort_size: number;
    retention_rate: number;
  }>;
  reconciliationAudit?: Array<{
    metric_name: string;
    bronze_value: number;
    silver_value: number;
    gold_value: number;
    diff_value: number;
    is_reconciled: boolean;
  }>;
  dbtLineageSummary?: {
    modelCount: number;
    sourceCount: number;
    testsPassed: number;
    testsFailed: number;
    totalTests: number;
  };
  recentEvents?: Array<{
    event_id: string;
    event_name: string;
    path: string | null;
    category: string;
    slug: string | null;
    created_at: string;
  }>;
  eventBreakdown?: Array<{ event_name: string; count: number }>;
}

const PIE_COLORS = ["#0F766E", "#4B8CF5", "#D97706", "#E66B50", "#8B5CF6", "#14B8A6"];

export function AdminAnalyticsCharts({
  data,
  loading,
  onRefresh,
  onGoSwitch,
}: {
  data: AnalyticsPayload | null;
  loading: boolean;
  onRefresh: () => void;
  onGoSwitch: () => void;
}) {
  const { lang } = useLang();
  const isZeroCost = data?.provider === "zero_cost";

  if (loading && !data) {
    return (
      <div className="surface-card p-10 text-center text-sm text-[var(--muted)]">
        Đang tải dữ liệu phân tích từ Data Warehouse...
      </div>
    );
  }

  if (data?.snapshotMissing) {
    return (
      <div className="surface-card p-8 flex flex-col items-center text-center gap-3">
        <AlertTriangle className="h-9 w-9 text-[var(--today)]" />
        <h2 className="text-lg font-bold">Chưa có snapshot Zero-Cost DWH</h2>
        <p className="text-sm text-[var(--muted)] max-w-lg">
          {data.error || "Hãy chạy workflow GitHub Actions dwh-elt.yml để tạo snapshot DuckDB + dbt lần đầu."}
        </p>
        <button
          type="button"
          onClick={onGoSwitch}
          className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          Mở DWH &amp; Kill Switch
        </button>
      </div>
    );
  }

  if (data?.gcpDisabled) {
    return (
      <div className="surface-card p-8 flex flex-col items-center text-center gap-3">
        <AlertTriangle className="h-9 w-9 text-[var(--today)]" />
        <h2 className="text-lg font-bold">GCP Analytics đang tạm tắt</h2>
        <p className="text-sm text-[var(--muted)] max-w-lg">
          {data.gcpError
            ? `Chi tiết: ${data.gcpError}`
            : `Công tắc GCP Free Trial đang OFF (hoặc đã qua ngày cắt ${data.settings?.auto_cutoff_date || "2027-01-26"}). Bạn có thể chuyển sang Zero-Cost DuckDB + dbt ($0 mãi mãi) ngay trong tab DWH & Kill Switch.`}
        </p>
        <button
          type="button"
          onClick={onGoSwitch}
          className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          Chuyển sang Zero-Cost DWH / Mở công tắc
        </button>
      </div>
    );
  }

  const totals = data?.totals || {};
  const daily = (data?.dailyKpis || []).map((d) => ({
    ...d,
    shortDate: String(d.metric_date).slice(5),
  }));
  const categories = (data?.categories || []).map((c) => ({
    ...c,
    label: `${getCategoryLabel(c.category, lang)}${c.abc_class ? ` [${c.abc_class}]` : ""}`,
  }));
  const modePie = (data?.templateModes || []).map((m) => ({
    name: m.plan_mode === "self_study" ? "Tự học (GOAL)" : "Ôn thi chứng chỉ",
    value: Number(m.count) || 0,
  }));
  const eventsPie = (data?.eventBreakdown || []).map((e) => ({
    name: e.event_name,
    value: Number(e.count) || 0,
  }));

  const completionPct =
    (totals.total_hours || 0) > 0
      ? Math.round(((totals.done_hours || 0) / (totals.total_hours || 1)) * 100)
      : 0;

  const lastSyncIso = isZeroCost
    ? data?.settings?.zero_cost_last_sync_at
    : data?.settings?.last_sync_at;

  // Build RFM segment rollup
  const rfmMap = new Map<string, number>();
  for (const row of data?.learnerSegments || []) {
    const seg = row.segment || "Chưa phân loại";
    rfmMap.set(seg, (rfmMap.get(seg) || 0) + 1);
  }
  const rfmCounts = Array.from(rfmMap.entries()).map(([segment, count]) => ({ segment, count }));

  // Build Cohort Retention Matrix
  const cohortRows = data?.cohortRetention || [];
  const cohortWeeks = Array.from(new Set(cohortRows.map((r) => r.cohort_label)));
  const maxWeekOffset = cohortRows.reduce((m, r) => Math.max(m, r.weeks_since), 0);
  const weekOffsets = Array.from({ length: Math.min(maxWeekOffset + 1, 10) }, (_, i) => i);
  const cohortLookup = new Map<string, { rate: number; active: number; size: number }>();
  for (const r of cohortRows) {
    cohortLookup.set(`${r.cohort_label}:${r.weeks_since}`, {
      rate: Number(r.retention_rate) || 0,
      active: r.active_learners,
      size: r.cohort_size,
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--muted)]">
          Nguồn:{" "}
          <code className="font-mono">
            {isZeroCost
              ? "studyhub_dwh.gold (DuckDB + dbt-duckdb · $0/mo)"
              : "erudite-skill-273102.studyhub_marts (BigQuery)"}
          </code>{" "}
          · Đồng bộ gần nhất:{" "}
          <strong>
            {lastSyncIso ? new Date(lastSyncIso).toLocaleString("vi-VN") : "Chưa có"}
          </strong>
          {isZeroCost && data?.dbtLineageSummary && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold bg-[var(--done-bg)] text-[var(--done-text)]">
              <ShieldCheck className="h-3 w-3" />
              dbt tests {data.dbtLineageSummary.testsPassed}/{data.dbtLineageSummary.totalTests}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới BI</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Người dùng", value: totals.total_users ?? 0, sub: isZeroCost ? "slv_learners" : "dim_users" },
          { label: "Lộ trình (Hubs)", value: totals.total_hubs ?? 0, sub: `${totals.total_tasks ?? 0} nhiệm vụ` },
          { label: "Mẫu lộ trình", value: totals.total_templates ?? 0, sub: `${totals.total_template_uses ?? 0} lượt dùng` },
          { label: "Giờ học đã xong", value: `${totals.done_hours ?? 0}h`, sub: `/${totals.total_hours ?? 0}h (${completionPct}%)` },
          { label: "Telemetry events", value: totals.total_events ?? 0, sub: isZeroCost ? "slv_app_events" : "fact_user_events" },
        ].map((k) => (
          <div key={k.label} className="surface-card p-4">
            <div className="text-xs font-semibold text-[var(--muted)]">{k.label}</div>
            <div className="text-2xl font-bold tabular mt-1">{k.value}</div>
            <div className="text-[11px] text-[var(--muted)] mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Daily Trend Area Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Xu hướng Giờ học &amp; Events theo ngày</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Từ mart_daily_kpis {isZeroCost ? "(kèm cờ is_complete & rolling 7d)" : "(kèm trung bình trượt 7 ngày)"}
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="shortDate" tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="planned_hours"
                  name="Giờ lên lịch"
                  stroke="#0F766E"
                  fill="#0F766E"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="completed_hours"
                  name="Giờ hoàn thành"
                  stroke="#4B8CF5"
                  fill="#4B8CF5"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Bar Chart */}
        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">
              Phân bổ 8 danh mục {isZeroCost ? "(ABC Pareto)" : ""}
            </h3>
            <p className="text-[11.5px] text-[var(--muted)]">Số Template vs Lộ trình người dùng (mart_category_breakdown)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted)" }} allowDecimals={false} />
                <YAxis type="category" dataKey="label" width={132} tick={{ fontSize: 11, fill: "var(--muted)" }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="template_count" name="Templates" fill="#0F766E" radius={[0, 4, 4, 0]} />
                <Bar dataKey="hub_count" name="Hubs" fill="#4B8CF5" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Zero-Cost Enterprise Insights: RFM + Cohort Retention + Reconciliation Audit */}
      {(rfmCounts.length > 0 || cohortWeeks.length > 0 || (data?.reconciliationAudit?.length || 0) > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {rfmCounts.length > 0 && (
            <div className="surface-card p-5 flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-bold">Phân khúc học viên RFM (mart_learner_segments)</h3>
                <p className="text-[11.5px] text-[var(--muted)]">
                  Recency · Frequency · Mastery bằng NTILE(5) — ẩn toàn bộ email gốc (chỉ giữ domain)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {rfmCounts.map((seg, i) => (
                  <div
                    key={seg.segment}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 flex items-center gap-2 text-xs"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                    />
                    <span className="font-semibold">{seg.segment}</span>
                    <span className="tabular font-bold text-[var(--accent)]">{seg.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(data?.reconciliationAudit?.length || 0) > 0 && (
            <div className="surface-card p-5 flex flex-col gap-3">
              <div>
                <h3 className="text-sm font-bold">Đối soát Medallion (mart_reconciliation_audit)</h3>
                <p className="text-[11.5px] text-[var(--muted)]">
                  Tự động kiểm tra khớp 100% giữa Bronze ↔ Silver OBT ↔ Gold Marts
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--muted)] uppercase">
                      <th className="py-1.5 pr-2">Chỉ số</th>
                      <th className="py-1.5 px-2 text-right">Bronze</th>
                      <th className="py-1.5 px-2 text-right">Silver</th>
                      <th className="py-1.5 px-2 text-right">Gold</th>
                      <th className="py-1.5 pl-2 text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data!.reconciliationAudit!.map((r) => (
                      <tr key={r.metric_name} className="border-b border-[var(--border)] last:border-none">
                        <td className="py-1.5 pr-2 font-mono">{r.metric_name}</td>
                        <td className="py-1.5 px-2 text-right tabular">{r.bronze_value}</td>
                        <td className="py-1.5 px-2 text-right tabular">{r.silver_value}</td>
                        <td className="py-1.5 px-2 text-right tabular">{r.gold_value}</td>
                        <td className="py-1.5 pl-2 text-right">
                          {r.is_reconciled ? (
                            <span className="inline-flex items-center gap-1 text-[var(--done-text)] font-bold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[var(--danger)] font-bold">
                              <XCircle className="h-3.5 w-3.5" /> FAIL
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {cohortWeeks.length > 0 && (
            <div className="surface-card p-5 flex flex-col gap-3 lg:col-span-2">
              <div>
                <h3 className="text-sm font-bold">Cohort Retention Heatmap (mart_cohort_retention)</h3>
                <p className="text-[11.5px] text-[var(--muted)]">
                  Tỷ lệ học viên quay lại theo từng tuần khởi tạo (+0w, +1w, +2w...)
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                      <th className="py-2 pr-3 font-mono">Cohort Week</th>
                      {weekOffsets.map((w) => (
                        <th key={w} className="py-2 px-2 text-center font-mono">+{w}w</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cohortWeeks.slice(0, 8).map((cw) => (
                      <tr key={cw} className="border-b border-[var(--border)] last:border-none">
                        <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">{cw}</td>
                        {weekOffsets.map((w) => {
                          const cell = cohortLookup.get(`${cw}:${w}`);
                          if (!cell) {
                            return (
                              <td key={w} className="py-2 px-2 text-center text-[var(--muted)]/40">—</td>
                            );
                          }
                          const pct = Math.round(cell.rate * 100);
                          const alpha = Math.max(0.12, Math.min(0.9, cell.rate));
                          return (
                            <td key={w} className="py-1.5 px-1 text-center">
                              <div
                                className="rounded-lg px-2 py-1 font-mono font-bold tabular text-[11px]"
                                style={{
                                  background: `rgba(15, 118, 110, ${alpha.toFixed(2)})`,
                                  color: cell.rate >= 0.45 ? "#fff" : "var(--text)",
                                }}
                                title={`${cell.active}/${cell.size} học viên`}
                              >
                                {pct}%
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pie / Donut Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Tỷ trọng Mẫu: Tự học vs Ôn thi</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Từ {isZeroCost ? "gold.mart_templates_dim" : "dim_templates"}
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={modePie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={3}>
                  {modePie.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Phân bổ Telemetry Events</h3>
            <p className="text-[11.5px] text-[var(--muted)]">
              Từ {isZeroCost ? "silver.slv_app_events" : "fact_user_events"}
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={eventsPie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={3}>
                  {eventsPie.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[(i + 2) % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <h3 className="text-sm font-bold">
            Top người học ({isZeroCost ? "mart_learner_segments" : "mart_user_engagement"})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)] uppercase">
                  <th className="py-2 pr-2">User</th>
                  <th className="py-2 px-2">Hubs</th>
                  <th className="py-2 px-2">Giờ</th>
                  <th className="py-2 pl-2 text-right">Events</th>
                </tr>
              </thead>
              <tbody>
                {(data?.users || []).map((u) => (
                  <tr key={u.user_id} className="border-b border-[var(--border)] last:border-none">
                    <td className="py-2 pr-2">
                      <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <span>{u.display_name}</span>
                        {u.segment && (
                          <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--surface-2)] text-[var(--muted)]">
                            {u.segment}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {u.email || (u.email_domain ? `@${u.email_domain} (stripped)` : "—")}
                      </div>
                    </td>
                    <td className="py-2 px-2 tabular">{u.hub_count}</td>
                    <td className="py-2 px-2 tabular">{u.done_hours}/{u.total_hours}h</td>
                    <td className="py-2 pl-2 text-right tabular font-semibold">{u.event_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface-card p-5 flex flex-col gap-3">
          <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-[var(--accent)]" />
            <span>Sự kiện gần đây ({isZeroCost ? "slv_app_events" : "fact_user_events"})</span>
          </h3>
          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
            {(data?.recentEvents || []).map((ev) => (
              <div key={ev.event_id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[var(--border)] last:border-none">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[var(--accent)]">{ev.event_name}</span>
                  {ev.path && <span className="text-[var(--muted)] ml-1.5 truncate">{ev.path}</span>}
                </div>
                <span className="text-[var(--muted)] tabular shrink-0">
                  {new Date(ev.created_at).toLocaleDateString("vi-VN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
