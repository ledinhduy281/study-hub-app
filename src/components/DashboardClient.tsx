"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  FileText,
  Globe,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import { CATEGORIES, getCategoryLabel } from "@/lib/categories";
import { estimateFinishDateISO } from "@/lib/scheduler";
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

interface ParsedSectionInput {
  title: string;
  lessonsText: string;
  estHours: number;
}

type StudyPace = "light" | "normal" | "deep";
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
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

function deriveShortTag(title: string, category: string): string {
  const words = title
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0].slice(0, 4)}-${words[1].slice(0, 4)}`.slice(0, 12);
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 10);
  }
  return category.toUpperCase().slice(0, 10) || "SELF-STUDY";
}

export function DashboardClient({
  user,
  initialHubs,
}: {
  user: Profile;
  initialHubs: HubSummary[];
}) {
  const router = useRouter();
  const { lang, t } = useLang();
  const d = t.dashboard;
  const [hubs, setHubs] = useState<HubSummary[]>(initialHubs);
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);
  const [openCreate, setOpenCreate] = useState(false);
  const [createMode, setCreateMode] = useState<"doc" | "exam">("doc");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("medicine");
  const [startDate, setStartDate] = useState(todayISO());
  const [weekdayHours, setWeekdayHours] = useState(1.5);
  const [weekendHours, setWeekendHours] = useState(2.5);
  const [restStart, setRestStart] = useState("");
  const [restEnd, setRestEnd] = useState("");
  const [restLabel, setRestLabel] = useState("");
  const [isPublic, setIsPublic] = useState(true);

  // Mode 1: Study from a Document
  const [docGoalTag, setDocGoalTag] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [tocText, setTocText] = useState("");
  const [pace, setPace] = useState<StudyPace>("normal");
  const [parsing, setParsing] = useState(false);
  const [parseUsedFallback, setParseUsedFallback] = useState(false);
  const [parsedSections, setParsedSections] = useState<ParsedSectionInput[]>([]);
  const [targetDate, setTargetDate] = useState(plusDaysISO(30));

  // Mode 2: Exam Prep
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

  const totalDocHours =
    Math.round(parsedSections.reduce((s, sec) => s + (Number(sec.estHours) || 0), 0) * 10) / 10;

  function syncTargetDate(sections: ParsedSectionInput[], sDate = startDate, wd = weekdayHours, we = weekendHours) {
    const sum = sections.reduce((s, sec) => s + (Number(sec.estHours) || 0), 0);
    if (sum > 0) {
      setTargetDate(estimateFinishDateISO(sDate, sum, wd, we));
    }
  }

  function handleSelectFile(file: File | null) {
    setError(null);
    if (file && file.size > MAX_UPLOAD_BYTES) {
      setError(d.fileTooLarge);
      setDocFile(null);
      return;
    }
    setDocFile(file);
  }

  async function handleParseDocument() {
    setError(null);
    if (!docFile && !tocText.trim()) {
      setError(d.parseError);
      return;
    }
    setParsing(true);
    try {
      let res: Response;
      if (docFile) {
        const fd = new FormData();
        fd.append("file", docFile);
        fd.append("pace", pace);
        if (title.trim()) fd.append("title", title.trim());
        res = await fetch("/api/documents/parse", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/documents/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: tocText,
            title: title.trim() || undefined,
            pace,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || d.parseError);
      const parsed = data.parsed as {
        title: string;
        usedFallback: boolean;
        sections: Array<{ title: string; lessons: string[]; estHours: number }>;
      };
      const mapped: ParsedSectionInput[] = parsed.sections.map((s) => ({
        title: s.title,
        lessonsText: s.lessons.join("\n"),
        estHours: s.estHours,
      }));
      setParsedSections(mapped);
      setParseUsedFallback(Boolean(parsed.usedFallback));
      if (!title.trim() && parsed.title) {
        setTitle(parsed.title);
      }
      syncTargetDate(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : d.parseError);
    } finally {
      setParsing(false);
    }
  }

  function updateSection(idx: number, patch: Partial<ParsedSectionInput>) {
    setParsedSections((prev) => {
      const next = prev.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec));
      if (patch.estHours !== undefined) syncTargetDate(next);
      return next;
    });
  }

  function addSectionRow() {
    setParsedSections((prev) => {
      const next = [...prev, { title: "", lessonsText: "", estHours: 2 }];
      syncTargetDate(next);
      return next;
    });
  }

  function removeSection(idx: number) {
    setParsedSections((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      syncTargetDate(next);
      return next;
    });
  }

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

      const payload =
        createMode === "doc"
          ? (() => {
              const validSections = parsedSections
                .map((s) => ({
                  title: s.title.trim(),
                  estHours: Math.max(0.5, Number(s.estHours) || 1),
                  lessons: s.lessonsText
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean),
                }))
                .filter((s) => s.title.length > 0);

              if (validSections.length === 0) {
                throw new Error(d.docNeedsSection);
              }

              const estHours = Math.max(
                0.5,
                Math.round(validSections.reduce((sum, s) => sum + s.estHours, 0) * 10) / 10
              );
              const tag = (docGoalTag.trim() || deriveShortTag(title, category)).toUpperCase().slice(0, 14);
              const resolvedTarget =
                targetDate > startDate
                  ? targetDate
                  : estimateFinishDateISO(startDate, estHours, weekdayHours, weekendHours);

              return {
                title,
                description,
                category,
                startDate,
                weekdayHours: Number(weekdayHours),
                weekendHours: Number(weekendHours),
                restRanges,
                isPublic,
                includeDp700Quiz: false,
                exams: [
                  {
                    code: "GOAL",
                    tag,
                    name: title.trim(),
                    examDate: resolvedTarget,
                    mode: "online" as const,
                    estHours,
                    color: "#0F766E",
                    domains: validSections.map((s) => ({
                      title: s.title,
                      lessons: s.lessons.length > 0 ? s.lessons : [s.title],
                    })),
                  },
                ],
              };
            })()
          : {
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
            };

      const res = await fetch("/api/hubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể tạo lộ trình.");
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
    const prevHubs = hubs;
    // Instant optimistic removal
    setHubs((prev) => prev.filter((h) => h.id !== hubId));
    try {
      const res = await fetch(`/api/hubs/${hubId}`, { method: "DELETE" });
      if (!res.ok) {
        setHubs(prevHubs);
        setError(lang === "en" ? "Could not delete plan." : "Không thể xóa lộ trình.");
      }
    } catch {
      setHubs(prevHubs);
      setError(lang === "en" ? "Could not delete plan." : "Không thể xóa lộ trình.");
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
            onClick={() => {
              setError(null);
              setOpenCreate(true);
            }}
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
            <article
              key={hub.id}
              onMouseEnter={() => router.prefetch(`/hubs/${hub.slug}`)}
              className="surface-card p-5 flex flex-col gap-3 hover:border-[var(--accent)]/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
                    {getCategoryLabel(hub.category, lang)}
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
                <h2 className="text-lg font-bold tracking-tight leading-snug">
                  <Link
                    href={`/hubs/${hub.slug}`}
                    prefetch={true}
                    onClick={() => setOpeningSlug(hub.slug)}
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    {hub.title}
                  </Link>
                </h2>
                {hub.description && (
                  <p className="text-[13px] text-[var(--muted)] mt-1 line-clamp-2">{hub.description}</p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular">
                  <span>
                    {hub.doneTasks}/{hub.totalTasks} {d.tasksLabel} · {hub.doneHours}/{hub.totalHours}h
                  </span>
                  <span className="font-bold text-[var(--text)]">{hub.progressPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <span
                    className="block h-full rounded-full transition-all"
                    style={{ width: `${hub.progressPct}%`, background: "var(--accent)" }}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="tabular">
                  {hub.examCount} {d.goalsSuffix} ({hub.passedExams} {d.passedLabel})
                  {hub.quizCount > 0 ? ` · ${hub.quizCount} ${d.quizBanksLabel}` : ""}
                </span>
                <Link
                  href={`/hubs/${hub.slug}`}
                  prefetch={true}
                  onClick={() => setOpeningSlug(hub.slug)}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0"
                >
                  <span>
                    {openingSlug === hub.slug
                      ? lang === "en"
                        ? "Opening..."
                        : "Đang mở..."
                      : d.openPlan}
                  </span>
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
        subtitle={createMode === "doc" ? d.docModalSub : d.modalSub}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleCreateHub} className="flex flex-col gap-4">
          {/* 2-mode toggle */}
          <div className="inline-flex w-full items-center gap-1 rounded-full border border-[var(--border)] p-1 bg-[var(--surface-2)]">
            <button
              type="button"
              onClick={() => {
                setCreateMode("doc");
                setError(null);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
              style={
                createMode === "doc"
                  ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--muted)" }
              }
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{d.modeDoc}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateMode("exam");
                setError(null);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
              style={
                createMode === "exam"
                  ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                  : { color: "var(--muted)" }
              }
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>{d.modeExam}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)] sm:col-span-2">
              {d.planName}
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={createMode === "doc" ? d.docPlanNamePh : d.planNamePh}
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
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === "en" ? c.en : c.vi}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
              {d.startDate}
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (createMode === "doc" && parsedSections.length > 0) {
                    syncTargetDate(parsedSections, val, weekdayHours, weekendHours);
                  }
                }}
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
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setWeekdayHours(val);
                  if (createMode === "doc" && parsedSections.length > 0) {
                    syncTargetDate(parsedSections, startDate, val, weekendHours);
                  }
                }}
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
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setWeekendHours(val);
                  if (createMode === "doc" && parsedSections.length > 0) {
                    syncTargetDate(parsedSections, startDate, weekdayHours, val);
                  }
                }}
                className="input-field tabular"
              />
            </label>
          </div>

          {createMode === "doc" ? (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                  {d.targetDate}
                  <input
                    type="date"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="input-field"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                  {d.docGoalTagPh}
                  <input
                    value={docGoalTag}
                    onChange={(e) => setDocGoalTag(e.target.value)}
                    placeholder={deriveShortTag(title, category)}
                    className="input-field"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-[var(--text)]">{d.uploadLabel}</span>
                  <span className="text-[11px] text-[var(--muted)]">{d.uploadHint}</span>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 cursor-pointer hover:border-[var(--accent)] transition-colors">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text)] min-w-0">
                    <Upload className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <span className="truncate">
                      {docFile
                        ? `${docFile.name} (${(docFile.size / 1024).toFixed(0)} KB)`
                        : ".pdf, .docx, .md, .txt, .csv"}
                    </span>
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.md,.txt,.csv"
                    onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  {docFile && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setDocFile(null);
                      }}
                      className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                    >
                      ×
                    </button>
                  )}
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
                  {d.orPasteToc}
                  <textarea
                    rows={4}
                    value={tocText}
                    onChange={(e) => setTocText(e.target.value)}
                    placeholder={d.tocPlaceholder}
                    className="input-field text-xs font-normal"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--muted)] mr-1">{d.paceLabel}:</span>
                    {(
                      [
                        { id: "light", label: d.paceLight },
                        { id: "normal", label: d.paceNormal },
                        { id: "deep", label: d.paceDeep },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPace(opt.id)}
                        className="rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer"
                        style={
                          pace === opt.id
                            ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                            : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--muted)" }
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={parsing || (!docFile && !tocText.trim())}
                    onClick={handleParseDocument}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{parsing ? d.parsingBtn : d.parseBtn}</span>
                  </button>
                </div>
              </div>

              {parseUsedFallback && parsedSections.length > 0 && (
                <div
                  className="rounded-lg px-3 py-2 text-xs font-medium"
                  style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
                >
                  {d.parsedFallbackNote}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    {d.parsedTitle} ({parsedSections.length})
                    {totalDocHours > 0 ? ` · ${d.totalEst}: ${totalDocHours}h` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={addSectionRow}
                    className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> {d.addChapter}
                  </button>
                </div>

                {parsedSections.map((sec, idx) => (
                  <div key={idx} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex flex-col gap-2">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        required
                        value={sec.title}
                        onChange={(e) => updateSection(idx, { title: e.target.value })}
                        placeholder={d.chapterTitlePh}
                        className="input-field sm:col-span-8 text-xs sm:text-sm"
                      />
                      <div className="sm:col-span-3 flex items-center gap-1">
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="12"
                          required
                          value={sec.estHours}
                          onChange={(e) => updateSection(idx, { estHours: Number(e.target.value) })}
                          className="input-field tabular text-xs sm:text-sm"
                        />
                        <span className="text-xs text-[var(--muted)] shrink-0">h</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSection(idx)}
                        aria-label="Remove chapter"
                        className="text-[var(--muted)] hover:text-[var(--danger)] p-1.5 justify-self-center cursor-pointer sm:col-span-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={sec.lessonsText}
                      onChange={(e) => updateSection(idx, { lessonsText: e.target.value })}
                      placeholder={d.lessonsPh}
                      className="input-field text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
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
          )}

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-col gap-2">
            <div className="text-xs font-bold text-[var(--text)]">{d.restTitle}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="date" value={restStart} onChange={(e) => setRestStart(e.target.value)} className="input-field" />
              <input type="date" value={restEnd} onChange={(e) => setRestEnd(e.target.value)} className="input-field" />
              <input value={restLabel} onChange={(e) => setRestLabel(e.target.value)} placeholder={d.restReason} className="input-field" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[var(--text)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              <span>{d.showPublic}</span>
            </label>
            {createMode === "exam" && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={includeDp700Quiz} onChange={(e) => setIncludeDp700Quiz(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
                <span>{d.includeDp700}</span>
              </label>
            )}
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
              {submitting ? d.creating : createMode === "doc" ? d.submitDocPlan : d.submitCreate}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
