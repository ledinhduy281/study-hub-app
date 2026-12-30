"use client";

import { useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import { CATEGORIES, getCategoryLabel } from "@/lib/categories";
import type {
  AdminOverview,
  Profile,
  StudyTemplate,
  TemplateStatus,
  UserRole,
  UserStatus,
} from "@/types/domain";

interface AdminUserRow extends Profile {
  hubCount: number;
}

interface AdminDashboardProps {
  currentAdmin: Profile;
  initialOverview: AdminOverview;
  initialUsers: AdminUserRow[];
  initialTemplates: StudyTemplate[];
}

export function AdminDashboard({
  currentAdmin,
  initialOverview,
  initialUsers,
  initialTemplates,
}: AdminDashboardProps) {
  const { lang, t } = useLang();
  const a = t.admin;
  const [tab, setTab] = useState<"overview" | "users" | "templates" | "audit">("overview");
  const [overview, setOverview] = useState(initialOverview);
  const [users, setUsers] = useState(initialUsers);
  const [templates, setTemplates] = useState(initialTemplates);
  const [error, setError] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [tplStatusFilter, setTplStatusFilter] = useState<"all" | TemplateStatus>("all");
  const [logFilter, setLogFilter] = useState("all");

  // Create official template modal
  const [openCreateTpl, setOpenCreateTpl] = useState(false);
  const [tplTitle, setTplTitle] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplCat, setTplCat] = useState("cloud");
  const [tplDiff, setTplDiff] = useState("Intermediate");
  const [tplExamName, setTplExamName] = useState("");
  const [tplExamTag, setTplExamTag] = useState("");
  const [tplHours, setTplHours] = useState(30);
  const [tplFeatured, setTplFeatured] = useState(true);

  async function refreshOverview() {
    const res = await fetch("/api/admin/overview");
    if (res.ok) {
      const data = await res.json();
      setOverview(data.overview);
    }
  }

  async function updateUser(userId: string, patch: { role?: UserRole; status?: UserStatus }) {
    setError(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...patch }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Không thể cập nhật người dùng.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u)));
    await refreshOverview();
  }

  async function updateTemplate(
    templateId: string,
    patch: { status?: TemplateStatus; isFeatured?: boolean }
  ) {
    setError(null);
    const res = await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, ...patch }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Không thể cập nhật template.");
      return;
    }
    setTemplates((prev) => prev.map((t) => (t.id === templateId ? data.template : t)));
    await refreshOverview();
  }

  async function deleteTemplate(templateId: string, title: string) {
    if (!window.confirm(`Xóa vĩnh viễn template "${title}"?`)) return;
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(templateId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
      await refreshOverview();
    }
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: tplTitle,
        description: tplDesc,
        category: tplCat,
        difficulty: tplDiff,
        isFeatured: tplFeatured,
        examName: tplExamName,
        examTag: tplExamTag,
        estHours: Number(tplHours),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Không thể tạo template.");
      return;
    }
    setTemplates((prev) => [data.template, ...prev]);
    setOpenCreateTpl(false);
    setTplTitle("");
    setTplDesc("");
    setTplExamName("");
    setTplExamTag("");
    await refreshOverview();
  }

  const filteredUsers = users.filter((u) => {
    const q = userQuery.trim().toLowerCase();
    return !q || `${u.displayName} ${u.username} ${u.email}`.toLowerCase().includes(q);
  });

  const filteredTemplates = templates.filter(
    (t) => tplStatusFilter === "all" || t.status === tplStatusFilter
  );

  const filteredLogs = overview.recentLogs.filter(
    (l) => logFilter === "all" || l.action.startsWith(logFilter)
  );

  const statusBadgeStyle = (s: TemplateStatus) => {
    if (s === "published") return { background: "var(--done-bg)", color: "var(--done-text)" };
    if (s === "pending") return { background: "var(--today-soft)", color: "var(--today-text)" };
    if (s === "archived") return { background: "var(--surface-2)", color: "var(--muted)" };
    return { background: "var(--info-soft)", color: "var(--info-text)" };
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            {a.badge} · {currentAdmin.email}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2">{a.title}</h1>
          <p className="text-sm text-[var(--muted)] mt-1">{a.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreateTpl(true)}
          className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{a.createOfficial}</span>
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        className="inline-flex w-full sm:w-auto items-center justify-between sm:justify-start gap-0.5 rounded-full border border-[var(--border)] p-1 bg-[var(--surface-2)]"
      >
        {[
          { id: "overview", label: a.tabOverview, icon: BarChart3 },
          { id: "users", label: `${a.tabUsers} (${users.length})`, icon: Users },
          { id: "templates", label: `${a.tabTemplates} (${templates.length})`, icon: ClipboardList },
          { id: "audit", label: a.tabAudit, icon: Activity },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id as typeof tab)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full px-2 sm:px-4 py-1.5 text-[11.5px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer"
              style={
                active
                  ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--muted)" }
              }
            >
              <Icon className="h-3.5 w-3.5 hidden sm:inline" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl px-4 py-2.5 text-xs font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
          {error}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: a.kpiUsers, val: overview.totalUsers, sub: `${overview.activeUsers} ${a.kpiActive}` },
              { label: a.kpiPlans, val: overview.totalHubs, sub: `${overview.publicHubs} ${a.kpiPublic}` },
              { label: a.kpiPublished, val: overview.publishedTemplates, sub: `${overview.pendingTemplates} ${a.kpiPending}` },
              { label: a.kpiUses, val: overview.totalClones, sub: a.kpiTotal },
              { label: a.kpiQuizzes, val: overview.totalQuizzes, sub: `${overview.totalQuestions} ${a.kpiQuestions}` },
            ].map((k) => (
              <div key={k.label} className="surface-card p-4">
                <div className="text-xs font-semibold text-[var(--muted)]">{k.label}</div>
                <div className="text-2xl font-bold tabular mt-1">{k.val}</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="surface-card p-5 flex flex-col gap-3">
              <h2 className="text-sm font-bold">{a.catBreakdown}</h2>
              {overview.categoryBreakdown.map((c) => {
                const max = Math.max(1, ...overview.categoryBreakdown.map((x) => x.count));
                return (
                  <div key={c.category} className="flex flex-col gap-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{getCategoryLabel(c.category, lang)}</span>
                      <span className="tabular">{c.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${(c.count / max) * 100}%`, background: "var(--accent)" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="surface-card p-5 flex flex-col gap-2.5">
              <h2 className="text-sm font-bold">{a.recentActivity}</h2>
              {overview.recentLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[var(--border)] last:border-none">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-[var(--accent)]">{log.action}</span>
                    <span className="text-[var(--muted)] ml-1.5">bởi {log.actorEmail}</span>
                  </div>
                  <span className="text-[var(--muted)] tabular shrink-0">
                    {new Date(log.createdAt).toLocaleDateString("vi-VN")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS */}
      {tab === "users" && (
        <div className="surface-card p-4 sm:p-5 flex flex-col gap-4">
          <div className="relative max-w-xs">
            <Search className="h-4 w-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Tìm tên, email, username..."
              className="input-field pl-9"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)] text-xs uppercase">
                  <th className="py-2.5 pr-3">Người dùng</th>
                  <th className="py-2.5 px-3">Hub</th>
                  <th className="py-2.5 px-3">Vai trò</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 pl-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentAdmin.id;
                  return (
                    <tr key={u.id} className="border-b border-[var(--border)] last:border-none">
                      <td className="py-3 pr-3">
                        <div className="font-bold">{u.displayName}</div>
                        <div className="text-xs text-[var(--muted)]">@{u.username} · {u.email}</div>
                      </td>
                      <td className="py-3 px-3 tabular font-semibold">{u.hubCount}</td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Vai trò của ${u.email}`}
                          value={u.role}
                          disabled={isSelf}
                          onChange={(e) => updateUser(u.id, { role: e.target.value as UserRole })}
                          className="input-field py-1 text-xs w-28"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={
                            u.status === "active"
                              ? { background: "var(--done-bg)", color: "var(--done-text)" }
                              : { background: "var(--danger-soft)", color: "var(--danger)" }
                          }
                        >
                          {u.status === "active" ? "Hoạt động" : "Tạm khóa"}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            updateUser(u.id, {
                              status: u.status === "active" ? "suspended" : "active",
                            })
                          }
                          className="btn-secondary rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-40"
                        >
                          {u.status === "active" ? "Tạm khóa" : "Mở khóa"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TEMPLATES */}
      {tab === "templates" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "pending", "published", "draft", "archived"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTplStatusFilter(s)}
                className="rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer capitalize"
                style={
                  tplStatusFilter === s
                    ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                    : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                }
              >
                {s === "all" ? "Tất cả" : s}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3">
            {filteredTemplates.map((tpl) => (
              <article key={tpl.id} className="surface-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase" style={statusBadgeStyle(tpl.status)}>
                      {tpl.status}
                    </span>
                    <span className="text-[11px] font-bold text-[var(--muted)]">{getCategoryLabel(tpl.category, lang)}</span>
                    {tpl.isFeatured && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold" style={{ color: "var(--today-text)" }}>
                        <Star className="h-3 w-3 fill-current" /> Nổi bật
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--muted)] tabular">{tpl.cloneCount} {a.usesSuffix}</span>
                  </div>
                  <h3 className="font-bold text-sm sm:text-base">{tpl.title}</h3>
                  <p className="text-xs text-[var(--muted)] mt-0.5">{tpl.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tpl.status !== "published" && (
                    <button
                      type="button"
                      onClick={() => updateTemplate(tpl.id, { status: "published" })}
                      className="btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {a.approve}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => updateTemplate(tpl.id, { isFeatured: !tpl.isFeatured })}
                    className="btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    title="Gắn nổi bật"
                  >
                    <Star className={`h-3.5 w-3.5 ${tpl.isFeatured ? "fill-current text-[var(--today)]" : ""}`} />
                  </button>
                  {tpl.status === "published" && (
                    <button
                      type="button"
                      onClick={() => updateTemplate(tpl.id, { status: "archived" })}
                      className="btn-secondary rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      {a.archive}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteTemplate(tpl.id, tpl.title)}
                    aria-label={`Xóa ${tpl.title}`}
                    className="btn-secondary rounded-lg px-2.5 py-1.5 text-xs cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {tab === "audit" && (
        <div className="surface-card p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "Tất cả" },
              { id: "user.", label: "User & RBAC" },
              { id: "template.", label: "Template & Duyệt" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLogFilter(f.id)}
                className="rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer"
                style={
                  logFilter === f.id
                    ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                    : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[560px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)] uppercase">
                  <th className="py-2 pr-3">Thời gian</th>
                  <th className="py-2 px-3">Người thực hiện</th>
                  <th className="py-2 px-3">Hành động</th>
                  <th className="py-2 px-3">Đối tượng</th>
                  <th className="py-2 pl-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="border-b border-[var(--border)] last:border-none">
                    <td className="py-2.5 pr-3 tabular text-[var(--muted)] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{log.actorEmail}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[var(--accent)]">{log.action}</td>
                    <td className="py-2.5 px-3 font-mono text-[var(--muted)]">{log.targetType}:{log.targetId}</td>
                    <td className="py-2.5 pl-3 text-[var(--muted)] max-w-[260px] truncate">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={openCreateTpl}
        onClose={() => setOpenCreateTpl(false)}
        title="Tạo Template chính thức"
      >
        <form onSubmit={handleCreateTemplate} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Tên Template *
            <input required value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} placeholder="VD: HashiCorp Terraform Associate (003)" className="input-field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Mô tả
            <input value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} placeholder="Lộ trình 21 ngày luyện lab + đề mẫu..." className="input-field" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Danh mục
              <select value={tplCat} onChange={(e) => setTplCat(e.target.value)} className="input-field">
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === "en" ? c.en : c.vi}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Độ khó
              <select value={tplDiff} onChange={(e) => setTplDiff(e.target.value)} className="input-field">
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Tên kỳ thi chính *
              <input required value={tplExamName} onChange={(e) => setTplExamName(e.target.value)} placeholder="Terraform Associate 003" className="input-field" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Tag ngắn *
              <input required value={tplExamTag} onChange={(e) => setTplExamTag(e.target.value)} placeholder="TF-003" className="input-field" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              Giờ học dự kiến
              <input type="number" min="1" max="300" required value={tplHours} onChange={(e) => setTplHours(Number(e.target.value))} className="input-field tabular" />
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text)] mt-5 cursor-pointer">
              <input type="checkbox" checked={tplFeatured} onChange={(e) => setTplFeatured(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              <span>Gắn nổi bật</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenCreateTpl(false)} className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              Hủy
            </button>
            <button type="submit" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              Xuất bản Template
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
