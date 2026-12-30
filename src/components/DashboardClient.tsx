"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  Globe,
  Lock,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import type { Profile } from "@/types/domain";

interface HubSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  isPublic: boolean;
  startDate: string;
  examCount: number;
  passedExams: number;
  totalTasks: number;
  doneTasks: number;
  totalHours: number;
  doneHours: number;
  progressPct: number;
  quizCount: number;
}

interface ExamRowInput {
  code: string;
  tag: string;
  name: string;
  examDate: string;
  examTime: string;
  locationName: string;
  mapUrl: string;
  estHours: number;
  color: string;
}

const DEFAULT_COLORS = ["#0F766E", "#4b8cf5", "#e66b50", "#d97706", "#c58b6d"];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusDaysISO(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function DashboardClient({
  user,
  initialHubs,
}: {
  user: Profile;
  initialHubs: HubSummary[];
}) {
  const router = useRouter();
  const { t } = useLang();
  const d = t.dashboard;
  const [hubs, setHubs] = useState<HubSummary[]>(initialHubs);
  const [openCreate, setOpenCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("data-ai");
  const [startDate, setStartDate] = useState(todayISO());
  const [weekdayHours, setWeekdayHours] = useState(2);
  const [weekendHours, setWeekendHours] = useState(4);
  const [restStart, setRestStart] = useState("");
  const [restEnd, setRestEnd] = useState("");
  const [restLabel, setRestLabel] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [includeDp700Quiz, setIncludeDp700Quiz] = useState(false);
  const [exams, setExams] = useState<ExamRowInput[]>([
    {
      code: "EX1",
      tag: "CERT-1",
      name: "",
      examDate: plusDaysISO(21),
      examTime: "",
      locationName: "",
      mapUrl: "",
      estHours: 24,
      color: "#0F766E",
    },
  ]);

  function addExamRow() {
    const idx = exams.length + 1;
    setExams((prev) => [
      ...prev,
      {
        code: `EX${idx}`,
        tag: `CERT-${idx}`,
        name: "",
        examDate: plusDaysISO(21 + idx * 10),
        examTime: "",
        locationName: "",
        mapUrl: "",
        estHours: 20,
        color: DEFAULT_COLORS[(idx - 1) % DEFAULT_COLORS.length],
      },
    ]);
  }

  function updateExam(idx: number, patch: Partial<ExamRowInput>) {
    setExams((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  function removeExam(idx: number) {
    setExams((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreateHub(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const restRanges =
        restStart && restEnd
          ? [{ start: restStart, end: restEnd, label: restLabel.trim() || "Ngày nghỉ kế hoạch" }]
          : [];

      const res = await fetch("/api/hubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          startDate,
          weekdayHours: Number(weekdayHours),
          weekendHours: Number(weekendHours),
          restRanges,
          isPublic,
          includeDp700Quiz,
          exams: exams.map((ex) => ({
            code: ex.code || ex.tag.slice(0, 4),
            tag: ex.tag,
            name: ex.name,
            examDate: ex.examDate,
            examTime: ex.examTime || undefined,
            locationName: ex.locationName || undefined,
            mapUrl: ex.mapUrl || undefined,
            mode: ex.locationName || ex.mapUrl ? "center" : "online",
            estHours: Number(ex.estHours) || 12,
            color: ex.color,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể tạo Study Hub.");
      setOpenCreate(false);
      router.push(`/hubs/${data.hub.slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã có lỗi xảy ra.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteHub(hubId: string, hubTitle: string) {
    if (!window.confirm(`${d.confirmDelete} "${hubTitle}"?`)) return;
    const res = await fetch(`/api/hubs/${hubId}`, { method: "DELETE" });
    if (res.ok) {
      setHubs((prev) => prev.filter((h) => h.id !== hubId));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{d.title}</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {d.greeting} <strong>{user.displayName}</strong> · {d.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/u/${user.username}`}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold"
          >
            <User className="h-4 w-4" />
            <span>{d.myPublicPage}</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpenCreate(true)}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{d.newPlan}</span>
          </button>
        </div>
      </div>

      {hubs.length === 0 ? (
        <div className="surface-card p-10 text-center flex flex-col items-center gap-3">
          <CalendarClock className="h-10 w-10 text-[var(--muted)]" strokeWidth={1.5} />
          <h2 className="text-lg font-bold">{d.emptyTitle}</h2>
          <p className="text-sm text-[var(--muted)] max-w-md">{d.emptyDesc}</p>
          <div className="flex flex-wrap justify-center gap-2 mt-1">
            <button
              type="button"
              onClick={() => setOpenCreate(true)}
              className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {d.newPlan}
            </button>
            <Link href="/templates" className="btn-secondary rounded-xl px-4 py-2 text-sm font-semibold">
              {d.chooseTemplate}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hubs.map((hub) => (
            <article key={hub.id} className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)] uppercase">
                    {hub.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--muted)]">
                    {hub.isPublic ? (
                      <>
                        <Globe className="h-3.5 w-3.5 text-[var(--accent)]" /> {d.publicLabel}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" /> {d.privateLabel}
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteHub(hub.id, hub.title)}
                  aria-label={`Delete ${hub.title}`}
                  className="text-[var(--muted)] hover:text-[var(--danger)] p-1 rounded-lg cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div>
                <h2 className="text-lg font-bold tracking-tight leading-snug">{hub.title}</h2>
                {hub.description && (
                  <p className="text-[13px] text-[var(--muted)] mt-1 line-clamp-2">{hub.description}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular">
                  <span>{hub.doneTasks}/{hub.totalTasks} {d.tasksLabel} · {hub.doneHours}/{hub.totalHours}h</span>
                  <span className="font-bold text-[var(--text)]">{hub.progressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <span
                    className="block h-full rounded-full transition-all"
                    style={{ width: `${hub.progressPct}%`, background: "var(--accent)" }}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="tabular">
                  {hub.examCount} ({hub.passedExams} {d.passedLabel}) · {hub.quizCount} {d.quizBanksLabel}
                </span>
                <Link
                  href={`/hubs/${hub.slug}`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
                >
                  <span>{d.openPlan}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title={d.modalTitle}
        subtitle={d.modalSub}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleCreateHub} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)] sm:col-span-2">
              {d.planName}
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={d.planNamePh}
                className="input-field"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)] sm:col-span-2">
              {d.planDesc}
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={d.planDescPh}
                className="input-field"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              {d.category}
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field">
                <option value="data-ai">{d.catDataAi}</option>
                <option value="cloud">{d.catCloud}</option>
                <option value="language">{d.catLanguage}</option>
                <option value="software">{d.catSoftware}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              {d.startDate}
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              {d.weekdayHours}
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="12"
                required
                value={weekdayHours}
                onChange={(e) => setWeekdayHours(Number(e.target.value))}
                className="input-field tabular"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              {d.weekendHours}
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="16"
                required
                value={weekendHours}
                onChange={(e) => setWeekendHours(Number(e.target.value))}
                className="input-field tabular"
              />
            </label>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-col gap-2">
            <div className="text-xs font-bold text-[var(--text)]">{d.restTitle}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="date" value={restStart} onChange={(e) => setRestStart(e.target.value)} className="input-field" />
              <input type="date" value={restEnd} onChange={(e) => setRestEnd(e.target.value)} className="input-field" />
              <input value={restLabel} onChange={(e) => setRestLabel(e.target.value)} placeholder={d.restReason} className="input-field" />
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {d.examsSection} ({exams.length})
              </span>
              <button
                type="button"
                onClick={addExamRow}
                className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> {d.addExam}
              </button>
            </div>

            {exams.map((ex, idx) => (
              <div key={idx} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input required value={ex.name} onChange={(e) => updateExam(idx, { name: e.target.value })} placeholder={d.examNamePh} className="input-field sm:col-span-5" />
                  <input required value={ex.tag} onChange={(e) => updateExam(idx, { tag: e.target.value, code: e.target.value.slice(0, 4) })} placeholder={d.examTagPh} className="input-field sm:col-span-2" />
                  <input type="date" required value={ex.examDate} onChange={(e) => updateExam(idx, { examDate: e.target.value })} className="input-field sm:col-span-3" />
                  <input type="number" min="1" max="300" required value={ex.estHours} onChange={(e) => updateExam(idx, { estHours: Number(e.target.value) })} placeholder={d.hoursPh} className="input-field sm:col-span-2 tabular" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input value={ex.examTime} onChange={(e) => updateExam(idx, { examTime: e.target.value })} placeholder={d.examTimePh} className="input-field sm:col-span-3" />
                  <input value={ex.locationName} onChange={(e) => updateExam(idx, { locationName: e.target.value })} placeholder={d.locationPh} className="input-field sm:col-span-4" />
                  <input value={ex.mapUrl} onChange={(e) => updateExam(idx, { mapUrl: e.target.value })} placeholder={d.mapPh} className="input-field sm:col-span-4" />
                  {exams.length > 1 && (
                    <button type="button" onClick={() => removeExam(idx)} aria-label="Remove exam" className="text-[var(--muted)] hover:text-[var(--danger)] p-2 justify-self-center cursor-pointer sm:col-span-1">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--text)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              <span>{d.showPublic}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeDp700Quiz} onChange={(e) => setIncludeDp700Quiz(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              <span>{d.includeDp700}</span>
            </label>
          </div>

          {error && (
            <div className="rounded-lg px-3 py-2 text-xs font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button type="button" onClick={() => setOpenCreate(false)} className="btn-secondary rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer">
              {d.cancel}
            </button>
            <button type="submit" disabled={submitting} className="btn-primary rounded-xl px-5 py-2 text-sm font-semibold cursor-pointer">
              {submitting ? d.creating : d.submitCreate}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
