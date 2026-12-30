import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CloudCog,
  Globe,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { listTemplates } from "@/lib/data/repository";
import { getCurrentUser } from "@/lib/auth/session";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { getCategoryLabel } from "@/lib/categories";

const FEATURE_ICONS = [CalendarClock, ClipboardCheck, CloudCog, Globe, ShieldCheck, Sparkles];

export default async function HomePage() {
  const [templates, user, lang] = await Promise.all([
    listTemplates({ includeAllStatuses: false }),
    getCurrentUser(),
    getServerLang(),
  ]);
  const featured = templates.slice(0, 3);
  const h = MESSAGES[lang].home;

  return (
    <div className="flex flex-col gap-12 sm:gap-16">
      <section className="pt-4 sm:pt-8">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          <span>{h.eyebrow}</span>
        </span>

        <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] max-w-3xl text-balance text-[var(--text)]">
          {h.title}
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[var(--muted)] max-w-[740px] leading-relaxed text-pretty">
          {h.subtitle}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href={user ? "/dashboard" : "/login"}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>{user ? h.ctaPlans : h.ctaStart}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </Link>
          <Link
            href="/templates"
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
          >
            <span>{h.ctaTemplates}</span>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {h.features.map((f, idx) => {
          const Icon = FEATURE_ICONS[idx] || Sparkles;
          return (
            <div key={f.title} className="surface-card p-5 flex flex-col gap-3">
              <span
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border"
                style={{
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)",
                }}
              >
                <Icon className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <h2 className="text-[15.5px] font-bold tracking-tight text-[var(--text)]">{f.title}</h2>
              <p className="text-[13.5px] text-[var(--muted)] leading-relaxed text-pretty">{f.desc}</p>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{h.featuredTitle}</h2>
            <p className="text-sm text-[var(--muted)] mt-1 text-pretty">{h.featuredSub}</p>
          </div>
          <Link href="/templates" className="text-sm font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1">
            <span>{h.viewAll}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {featured.map((tpl) => (
            <article key={tpl.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
                  {getCategoryLabel(tpl.category, lang)}
                </span>
                <span className="text-xs font-semibold text-[var(--muted)] tabular">
                  {tpl.cloneCount} {h.usesSuffix}
                </span>
              </div>
              <h3 className="text-[15.5px] font-bold tracking-tight leading-snug">
                <Link href={`/templates/${tpl.slug}`} className="hover:text-[var(--accent)] transition-colors">
                  {tpl.title}
                </Link>
              </h3>
              <p className="text-[13.5px] text-[var(--muted)] leading-relaxed text-pretty flex-1">{tpl.description}</p>
              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {tpl.examCount} {h.examsLabel} · {tpl.totalHours}h
                </span>
                <Link href={`/templates/${tpl.slug}`} className="font-semibold text-[var(--accent)] hover:underline">
                  {h.useTemplate}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
