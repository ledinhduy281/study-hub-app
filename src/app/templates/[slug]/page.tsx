import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, ClipboardCheck, ExternalLink, Star } from "lucide-react";
import { getTemplateBySlugOrId } from "@/lib/data/repository";
import { getCurrentUser } from "@/lib/auth/session";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { getCategoryLabel } from "@/lib/categories";
import { addDaysISO, generateSchedule } from "@/lib/scheduler";
import { UseTemplateButton } from "@/components/UseTemplateButton";
import type { CurriculumDomain, Exam } from "@/types/domain";

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [tpl, user, lang] = await Promise.all([
    getTemplateBySlugOrId(slug),
    getCurrentUser(),
    getServerLang(),
  ]);

  if (!tpl) notFound();

  const td = MESSAGES[lang].tplDetail;
  const tp = MESSAGES[lang].templates;
  const isSelfStudy =
    (tpl.payload.exams || []).length > 0 &&
    (tpl.payload.exams || []).every((e) => e.code === "GOAL");

  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const previewExams: Exam[] = (tpl.payload.exams || []).map((ex, idx) => ({
    id: `preview-ex-${idx}`,
    hubId: "preview",
    code: ex.code,
    name: ex.name,
    tag: ex.tag,
    color: ex.color || "#0F766E",
    examDate: addDaysISO(todayISO, ex.offsetDays || 30),
    examTime: ex.examTime || null,
    locationName: ex.locationName || null,
    mapUrl: ex.mapUrl || null,
    mode: ex.mode || "online",
    estHours: Number(ex.estHours) || 12,
    result: null,
    links: ex.links || [],
    position: idx,
  }));

  const previewDomains: CurriculumDomain[] = (tpl.payload.exams || []).flatMap((ex, idx) =>
    (ex.domains || []).map((dom, dIdx) => ({
      id: `preview-dom-${idx}-${dIdx}`,
      hubId: "preview",
      examId: `preview-ex-${idx}`,
      title: dom.title,
      resourceUrl: dom.resourceUrl || null,
      resourceLabel: dom.resourceLabel || null,
      labDescription: dom.labDescription || null,
      lessons: (dom.lessons || []).map((label, lIdx) => ({
        id: `l${lIdx + 1}`,
        label,
        done: false,
      })),
      note: "",
      position: dIdx,
    }))
  );

  const examMap = new Map(previewExams.map((e) => [e.id, e]));
  const previewDays = generateSchedule({
    hubId: "preview",
    startDate: todayISO,
    weekdayHours: tpl.payload.weekdayHours || 2,
    weekendHours: tpl.payload.weekendHours || 4,
    restRanges: [],
    exams: previewExams,
    domains: previewDomains,
  }).slice(0, 14);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/templates"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{td.back}</span>
        </Link>
      </div>

      <section className="surface-card p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
              {getCategoryLabel(tpl.category, lang)}
            </span>
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold border border-[var(--border)] text-[var(--muted)]">
              {tpl.difficulty}
            </span>
            {tpl.isFeatured && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
              >
                <Star className="h-3 w-3 fill-current" /> {tp.featured}
              </span>
            )}
          </div>
          <span className="text-xs font-semibold text-[var(--muted)] tabular">
            {tpl.cloneCount} {tp.usesSuffix}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">{tpl.title}</h1>
            <p className="text-sm sm:text-[15px] text-[var(--muted)] mt-2 leading-relaxed max-w-2xl">
              {tpl.description}
            </p>
          </div>
          <div className="shrink-0">
            <UseTemplateButton templateId={tpl.id} slug={tpl.slug} isLoggedIn={Boolean(user)} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border)] text-xs">
          <div>
            <div className="text-[var(--muted)]">{td.totalHours}</div>
            <div className="text-base font-bold tabular mt-0.5">{tpl.totalHours}h</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">{isSelfStudy ? tp.goalsSuffix : tp.examsSuffix}</div>
            <div className="text-base font-bold tabular mt-0.5">{tpl.examCount}</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">{td.weekday}</div>
            <div className="text-base font-bold tabular mt-0.5">{tpl.payload.weekdayHours || 2}h</div>
          </div>
          <div>
            <div className="text-[var(--muted)]">{td.weekend}</div>
            <div className="text-base font-bold tabular mt-0.5">{tpl.payload.weekendHours || 4}h</div>
          </div>
        </div>

        {tpl.payload.includeDp700Quiz && (
          <div
            className="rounded-xl border p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium"
            style={{
              background: "var(--accent-soft)",
              borderColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
              color: "var(--text)",
            }}
          >
            <ClipboardCheck className="h-4 w-4 text-[var(--accent)] shrink-0" />
            <span>{td.includesQuiz}</span>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold tracking-tight">{isSelfStudy ? td.goalsTitle : td.examsTitle}</h2>
        <div className="grid grid-cols-1 gap-3">
          {(tpl.payload.exams || []).map((ex, idx) => (
            <article key={`${ex.code}-${idx}`} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ background: ex.color || "#0F766E" }} />
                  <h3 className="text-base font-bold">{ex.name}</h3>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
                    {ex.tag}
                  </span>
                </div>
                <span className="text-xs font-semibold text-[var(--muted)] tabular">
                  {ex.estHours}h {td.targetHours} ·{" "}
                  {ex.mode === "center" ? td.center : isSelfStudy ? td.selfStudy : td.online}
                </span>
              </div>

              {ex.links && ex.links.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ex.links.map((lk) => (
                    <a
                      key={lk.url}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      <span>{lk.label}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}

              {ex.domains && ex.domains.length > 0 && (
                <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]">
                  {ex.domains.map((dom, dIdx) => (
                    <details key={dIdx} open={dIdx === 0} className="clean-accordion rounded-xl border border-[var(--border)] bg-[var(--bg)] overflow-hidden">
                      <summary className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold">
                        <span>{dom.title}</span>
                        <span className="text-xs text-[var(--muted)] tabular shrink-0">
                          {dom.lessons.length} {td.lessonsCount}
                        </span>
                      </summary>
                      <ul className="px-3.5 pb-3 pt-1 flex flex-col gap-1.5 border-t border-[var(--border)] text-xs sm:text-[13px] text-[var(--muted)]">
                        {dom.lessons.map((lesson, lIdx) => (
                          <li key={lIdx} className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                            <span>{lesson}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight inline-flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[var(--accent)]" />
            <span>{td.sampleScheduleTitle}</span>
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">{td.sampleScheduleSub}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {previewDays.map((day) => {
            if (day.dayType === "exam") {
              const ex = day.examId ? examMap.get(day.examId) : null;
              return (
                <div key={day.id} className="surface-card p-3.5 border-l-4 text-xs sm:text-sm font-bold" style={{ borderLeftColor: ex?.color || "#0F766E" }}>
                  <span className="tabular mr-2">{day.date}</span> · {isSelfStudy ? td.goalDay : td.examDay}: {ex?.name}
                </div>
              );
            }
            return (
              <div key={day.id} className="surface-card p-3.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-bold tabular">
                  <span>{day.date}</span>
                  <span className="text-[var(--muted)]">
                    {day.tasks.reduce((s, t) => s + t.hours, 0)}h
                  </span>
                </div>
                {day.tasks.map((task) => {
                  const ex = examMap.get(task.examId);
                  return (
                    <div key={task.id} className="text-xs text-[var(--muted)] flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ background: ex?.color || "#0F766E" }} />
                      <span className="truncate flex-1">{task.title}</span>
                      <span className="tabular shrink-0">{task.hours}h</span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
