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
import { Activity, AlertTriangle, RefreshCw } from "lucide-react";
import { getCategoryLabel } from "@/lib/categories";
import { useLang } from "@/components/LanguageProvider";

export interface AnalyticsPayload {
  gcpDisabled?: boolean;
  gcpError?: string;
  settings?: {
    enabled?: boolean;
    auto_cutoff_date?: string;
    last_sync_at?: string | null;
    last_sync_status?: string;
    last_sync_rows?: number;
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
  }>;
  planModes?: Array<{ plan_mode: string; count: number; total_hours: number }>;
  templateModes?: Array<{ plan_mode: string; count: number; uses: number }>;
  users?: Array<{
    user_id: string;
    display_name: string;
    email: string;
    role: string;
    hub_count: number;
    done_hours: number;
    total_hours: number;
    event_count: number;
    days_since_active: number;
  }>;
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

  if (loading && !data) {
    return (
      <div className="surface-card p-10 text-center text-sm text-[var(--muted)]">
        Đang tải dữ liệu phân tích từ GCP BigQuery (`studyhub_marts`)...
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
            : `Công tắc GCP Free Trial đang OFF (hoặc đã qua ngày cắt ${data.settings?.auto_cutoff_date || "2027-01-26"}). Bạn vẫn dùng bình thường tab Operations (Supabase).`}
        </p>
        <button
          type="button"
          onClick={onGoSwitch}
          className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
        >
          Mở công tắc GCP
        </button>
      </div>
    );
  }

  const totals = data?.totals || {};
  const daily = (data?.dailyKpis || []).map((d) => ({
    ...d,
    shortDate: d.metric_date.slice(5),
  }));
  const categories = (data?.categories || []).map((c) => ({
    ...c,
    label: getCategoryLabel(c.category, lang),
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--muted)]">
          Nguồn: <code className="font-mono">erudite-skill-273102.studyhub_marts</code> · Đồng bộ gần nhất:{" "}
          <strong>
            {data?.settings?.last_sync_at
              ? new Date(data.settings.last_sync_at).toLocaleString("vi-VN")
              : "Chưa có"}
          </strong>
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
          { label: "Người dùng", value: totals.total_users ?? 0, sub: "dim_users" },
          { label: "Lộ trình (Hubs)", value: totals.total_hubs ?? 0, sub: `${totals.total_tasks ?? 0} nhiệm vụ` },
          { label: "Mẫu lộ trình", value: totals.total_templates ?? 0, sub: `${totals.total_template_uses ?? 0} lượt dùng` },
          { label: "Giờ học đã xong", value: `${totals.done_hours ?? 0}h`, sub: `/${totals.total_hours ?? 0}h (${completionPct}%)` },
          { label: "Telemetry events", value: totals.total_events ?? 0, sub: "fact_user_events" },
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
            <p className="text-[11.5px] text-[var(--muted)]">Từ mart_daily_kpis (kèm trung bình trượt 7 ngày)</p>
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
            <h3 className="text-sm font-bold">Phân bổ 8 danh mục</h3>
            <p className="text-[11.5px] text-[var(--muted)]">Số Template vs Lộ trình người dùng (mart_category_breakdown)</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted)" }} allowDecimals={false} />
                <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 11, fill: "var(--muted)" }} />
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

      {/* Pie / Donut Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Tỷ trọng Mẫu: Tự học vs Ôn thi</h3>
            <p className="text-[11.5px] text-[var(--muted)]">Từ dim_templates</p>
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
            <p className="text-[11.5px] text-[var(--muted)]">Từ fact_user_events</p>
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
          <h3 className="text-sm font-bold">Top người học (mart_user_engagement)</h3>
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
                      <div className="font-semibold">{u.display_name}</div>
                      <div className="text-[11px] text-[var(--muted)]">{u.email}</div>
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
            <span>Sự kiện gần đây (fact_user_events)</span>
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
