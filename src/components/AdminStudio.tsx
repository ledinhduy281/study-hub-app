"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Code2, LogOut, Power, Settings2, ShieldCheck } from "lucide-react";
import { AdminAnalyticsCharts, type AnalyticsPayload } from "@/components/AdminAnalyticsCharts";
import { AdminSqlWorkbench } from "@/components/AdminSqlWorkbench";
import { AdminGcpSwitch } from "@/components/AdminGcpSwitch";
import { AdminDashboard } from "@/components/AdminDashboard";
import type { AdminOverview, Profile, StudyTemplate } from "@/types/domain";

interface AdminStudioProps {
  username: string;
  initialOverview: AdminOverview;
  initialUsers: Array<Profile & { hubCount: number }>;
  initialTemplates: StudyTemplate[];
}

export function AdminStudio({
  username,
  initialOverview,
  initialUsers,
  initialTemplates,
}: AdminStudioProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"analytics" | "sql" | "gcp" | "ops">("analytics");
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [switchInfo, setSwitchInfo] = useState<{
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
  }>({ settings: { enabled: true, auto_cutoff_date: "2027-01-26" }, scheduler: {} });

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const [aRes, sRes] = await Promise.all([
        fetch("/api/admin/analytics", { cache: "no-store" }),
        fetch("/api/admin/kill-switch", { cache: "no-store" }),
      ]);
      if (aRes.ok) {
        const aData = await aRes.json();
        setAnalytics(aData);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setSwitchInfo({
          settings: sData.settings || { enabled: true, auto_cutoff_date: "2027-01-26" },
          scheduler: sData.scheduler || {},
        });
      }
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleLogout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.refresh();
  }

  const standaloneAdminProfile: Profile = {
    id: "standalone-admin",
    username,
    displayName: "Admin",
    email: "admin@studyhub.studio",
    role: "admin",
    status: "active",
    bio: "",
    createdAt: new Date().toISOString(),
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Isolated Admin Studio · @{username}</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2">
            GCP Analytics &amp; Operations
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            BigQuery Medallion Warehouse (`studyhub_raw → staging → marts`) · Dataform · Cloud Run
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Đăng xuất Admin</span>
        </button>
      </div>

      {/* Studio Tabs */}
      <div
        role="tablist"
        className="inline-flex w-full sm:w-auto flex-wrap items-center gap-0.5 rounded-2xl sm:rounded-full border border-[var(--border)] p-1 bg-[var(--surface-2)]"
      >
        {[
          { id: "analytics", label: "Analytics BI", icon: BarChart3 },
          { id: "sql", label: "SQL Workbench", icon: Code2 },
          { id: "gcp", label: "GCP & Kill Switch", icon: Power },
          { id: "ops", label: "Operations", icon: Settings2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id as typeof tab)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              style={
                active
                  ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--muted)" }
              }
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === "analytics" && (
        <AdminAnalyticsCharts
          data={analytics}
          loading={loadingAnalytics}
          onRefresh={loadAnalytics}
          onGoSwitch={() => setTab("gcp")}
        />
      )}

      {tab === "sql" && <AdminSqlWorkbench />}

      {tab === "gcp" && (
        <AdminGcpSwitch
          settings={switchInfo.settings}
          scheduler={switchInfo.scheduler}
          pipelineHealth={
            (analytics as unknown as { pipelineHealth?: Array<{ layer: string; table_name: string; row_count: number; last_updated_at: string | null }> })?.pipelineHealth || []
          }
          onRefresh={loadAnalytics}
        />
      )}

      {tab === "ops" && (
        <AdminDashboard
          currentAdmin={standaloneAdminProfile}
          initialOverview={initialOverview}
          initialUsers={initialUsers}
          initialTemplates={initialTemplates}
        />
      )}
    </div>
  );
}
