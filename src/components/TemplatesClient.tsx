"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Search, Star } from "lucide-react";
import type { StudyTemplate } from "@/types/domain";

const CATEGORIES = [
  { id: "all", label: "Tất cả" },
  { id: "data-ai", label: "Data & AI" },
  { id: "cloud", label: "Cloud" },
  { id: "language", label: "Ngoại ngữ" },
  { id: "software", label: "Software" },
];

export function TemplatesClient({
  initialTemplates,
  isLoggedIn,
}: {
  initialTemplates: StudyTemplate[];
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = initialTemplates.filter((t) => {
    if (category !== "all" && t.category !== category) return false;
    const kw = search.trim().toLowerCase();
    if (kw && !`${t.title} ${t.description} ${t.category} ${t.difficulty}`.toLowerCase().includes(kw)) {
      return false;
    }
    return true;
  });

  async function handleClone(tplId: string) {
    if (!isLoggedIn) {
      router.push("/login");
      return;
    }
    setCloningId(tplId);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${tplId}/clone`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể nhân bản template.");
      router.push(`/hubs/${data.hub.slug}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Đã có lỗi xảy ra.");
    } finally {
      setCloningId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Thư viện Template</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Chọn lộ trình chuẩn đã được kiểm duyệt, nhân bản về Hub của bạn và tùy chỉnh lịch học theo thời gian riêng.
        </p>
      </div>

      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              aria-pressed={category === c.id}
              className="rounded-full px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors"
              style={
                category === c.id
                  ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                  : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
              }
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm template..."
            className="input-field pl-9"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-2.5 text-sm font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="surface-card p-10 text-center text-sm text-[var(--muted)]">
          Không tìm thấy template nào khớp bộ lọc.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => (
            <article key={tpl.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase bg-[var(--surface-2)] text-[var(--muted)]">
                    {tpl.category}
                  </span>
                  {tpl.isFeatured && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
                    >
                      <Star className="h-3 w-3 fill-current" /> Nổi bật
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-[var(--muted)] tabular">{tpl.cloneCount} clone</span>
              </div>

              <h2 className="text-base font-bold tracking-tight leading-snug">{tpl.title}</h2>
              <p className="text-[13px] text-[var(--muted)] leading-relaxed flex-1">{tpl.description}</p>

              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-2 border-t border-[var(--border)]">
                <span className="tabular">{tpl.examCount} kỳ thi · {tpl.totalHours}h · {tpl.difficulty}</span>
              </div>

              <button
                type="button"
                disabled={cloningId === tpl.id}
                onClick={() => handleClone(tpl.id)}
                className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{cloningId === tpl.id ? "Đang nhân bản..." : "Nhân bản về Hub của tôi"}</span>
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
