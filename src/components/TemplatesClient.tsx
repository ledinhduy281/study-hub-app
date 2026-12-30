"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Search, Star } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import { CATEGORIES, getCategoryLabel } from "@/lib/categories";
import type { StudyTemplate } from "@/types/domain";

export function TemplatesClient({
  initialTemplates,
  isLoggedIn,
}: {
  initialTemplates: StudyTemplate[];
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const tp = t.templates;

  const categories = [
    { id: "all", label: tp.all },
    ...CATEGORIES.map((c) => ({ id: c.id, label: lang === "en" ? c.en : c.vi })),
  ];

  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = initialTemplates.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    const kw = search.trim().toLowerCase();
    if (kw && !`${item.title} ${item.description} ${item.category} ${item.difficulty}`.toLowerCase().includes(kw)) {
      return false;
    }
    return true;
  });

  async function handleUseTemplate(tplId: string) {
    if (!isLoggedIn) {
      router.push("/login");
      return;
    }
    setCloningId(tplId);
    setError(null);
    try {
      const res = await fetch(`/api/templates/${tplId}/clone`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || tp.error);
      router.push(`/hubs/${data.hub.slug}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : tp.error);
    } finally {
      setCloningId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{tp.title}</h1>
        <p className="text-sm text-[var(--muted)] mt-1">{tp.subtitle}</p>
      </div>

      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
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
          <Search className="h-4 w-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tp.searchPh}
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
        <div className="surface-card p-10 text-center text-sm text-[var(--muted)]">{tp.empty}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => {
            const isSelfStudy =
              (tpl.payload.exams || []).length > 0 &&
              (tpl.payload.exams || []).every((e) => e.code === "GOAL");
            return (
            <article key={tpl.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)] truncate">
                    {getCategoryLabel(tpl.category, lang)}
                  </span>
                  {tpl.isFeatured && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0"
                      style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
                    >
                      <Star className="h-3 w-3 fill-current" /> {tp.featured}
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-[var(--muted)] tabular shrink-0">
                  {tpl.cloneCount} {tp.usesSuffix}
                </span>
              </div>

              <h2 className="text-base font-bold tracking-tight leading-snug">
                <Link href={`/templates/${tpl.slug}`} className="hover:text-[var(--accent)] transition-colors">
                  {tpl.title}
                </Link>
              </h2>
              <p className="text-[13px] text-[var(--muted)] leading-relaxed flex-1">{tpl.description}</p>

              <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-2 border-t border-[var(--border)]">
                <span className="tabular">
                  {tpl.examCount} {isSelfStudy ? tp.goalsSuffix : tp.examsSuffix} · {tpl.totalHours}h · {tpl.difficulty}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/templates/${tpl.slug}`}
                  className="btn-secondary flex-1 inline-flex items-center justify-center rounded-xl py-2 text-xs sm:text-sm font-semibold"
                >
                  {tp.previewBtn}
                </Link>
                <button
                  type="button"
                  disabled={cloningId === tpl.id}
                  onClick={() => handleUseTemplate(tpl.id)}
                  className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{cloningId === tpl.id ? tp.creating : tp.useBtn}</span>
                </button>
              </div>
            </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
