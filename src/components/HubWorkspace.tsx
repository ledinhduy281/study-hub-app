"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Globe,
  LayoutGrid,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { QuizRunner } from "@/components/QuizRunner";
import {
  QuizImportModal,
  downloadSampleQuizCsv,
  type QuizImportMode,
} from "@/components/QuizImportModal";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import { getCategoryLabel } from "@/lib/categories";
import { getCertPracticeRecommendations } from "@/lib/cert-resources";
import type { QuizBank, StudyHubDetail } from "@/types/domain";

interface HubWorkspaceProps {
  initialHub: StudyHubDetail;
  canEdit: boolean;
  isLoggedIn: boolean;
}

type UndoEntry =
  | { kind: "task"; taskId: string; prevDone: boolean; title: string }
  | { kind: "lesson"; domainId: string; lessonId: string; prevDone: boolean; title: string };

interface ToastState {
  id: number;
  kind: "success" | "error";
  text: string;
  canUndo: boolean;
}

function shortLabel(text: string, max = 46) {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function getInitialFocusDayId(h: StudyHubDetail): string | null {
  const next = h.days.find((d) => d.dayType === "study" && d.tasks.some((t) => !t.isDone));
  return next?.id || h.days.find((d) => d.dayType === "study")?.id || h.days[0]?.id || null;
}

function CheckBox({
  checked,
  disabled,
  onChange,
  size = "md",
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "h-[18px] w-[18px]" : "h-5 w-5";
  return (
    <span className="relative inline-flex shrink-0 mt-0.5">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        aria-hidden="true"
        className={`${dim} inline-flex items-center justify-center rounded-md border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]/40 peer-active:scale-90 ${
          disabled ? "opacity-50" : "group-hover:border-[var(--accent)]"
        }`}
        style={
          checked
            ? {
                background: "var(--accent)",
                borderColor: "var(--accent)",
                color: "var(--accent-text)",
              }
            : {
                background: "var(--surface)",
                borderColor: "var(--border)",
                color: "transparent",
              }
        }
      >
        <Check
          className={`${size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} transition-transform duration-150 ${
            checked ? "scale-100" : "scale-0"
          }`}
          strokeWidth={2.8}
        />
      </span>
    </span>
  );
}

export function HubWorkspace({ initialHub, canEdit, isLoggedIn }: HubWorkspaceProps) {
  const { lang, t } = useLang();
  const h = t.hub;
  const [hub, setHub] = useState<StudyHubDetail>(initialHub);
  const isSelfStudy = hub.exams.length > 0 && hub.exams.every((e) => e.code === "GOAL");
  const [tab, setTab] = useState<"overview" | "schedule" | "curriculum" | "quiz">("overview");
  const [examFilter, setExamFilter] = useState("all");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [activeQuizIdx, setActiveQuizIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [openQuizImport, setOpenQuizImport] = useState(false);
  const [quizImportMode, setQuizImportMode] = useState<QuizImportMode>("ai");
  const [pinnedFocusDayId, setPinnedFocusDayId] = useState<string | null>(() =>
    getInitialFocusDayId(initialHub)
  );
  const [syncingKeys, setSyncingKeys] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<ToastState | null>(null);

  const undoStackRef = useRef<UndoEntry[]>([]);
  const opSeqRef = useRef<Map<string, number>>(new Map());
  const queueRef = useRef<Map<string, Promise<void>>>(new Map());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef(0);

  const showToast = useCallback(
    (kind: "success" | "error", text: string, canUndo = false) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      const id = ++toastIdRef.current;
      setToast({ id, kind, text, canUndo });
      toastTimerRef.current = setTimeout(() => {
        setToast((cur) => (cur && cur.id === id ? null : cur));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const setKeySyncing = useCallback((key: string, active: boolean) => {
    setSyncingKeys((prev) => {
      const next = new Set(prev);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const enqueueOp = useCallback((queueKey: string, job: () => Promise<void>) => {
    const prev = queueRef.current.get(queueKey) || Promise.resolve();
    const next = prev.catch(() => undefined).then(job);
    queueRef.current.set(queueKey, next);
    void next.finally(() => {
      if (queueRef.current.get(queueKey) === next) {
        queueRef.current.delete(queueKey);
      }
    });
  }, []);

  const applyTaskDone = useCallback((taskId: string, isDone: boolean) => {
    setHub((prev) => ({
      ...prev,
      days: prev.days.map((day) => ({
        ...day,
        tasks: day.tasks.map((t) => (t.id === taskId ? { ...t, isDone } : t)),
      })),
    }));
  }, []);

  const applyLessonDone = useCallback((domainId: string, lessonId: string, done: boolean) => {
    setHub((prev) => ({
      ...prev,
      domains: prev.domains.map((dom) =>
        dom.id === domainId
          ? {
              ...dom,
              lessons: dom.lessons.map((l) => (l.id === lessonId ? { ...l, done } : l)),
            }
          : dom
      ),
    }));
  }, []);

  // Add Task modal
  const [openAddTask, setOpenAddTask] = useState(false);
  const [taskDate, setTaskDate] = useState(hub.startDate);
  const [taskExamId, setTaskExamId] = useState(hub.exams[0]?.id || "");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskHours, setTaskHours] = useState(1.5);

  const examMap = useMemo(() => new Map(hub.exams.map((e) => [e.id, e])), [hub.exams]);
  const certRecs = useMemo(() => getCertPracticeRecommendations(hub), [hub]);

  const stats = useMemo(() => {
    const allTasks = hub.days.flatMap((d) => d.tasks);
    const totalTasks = allTasks.length;
    const doneTasks = allTasks.filter((t) => t.isDone).length;
    const totalHours = Math.round(allTasks.reduce((s, t) => s + t.hours, 0) * 10) / 10;
    const doneHours = Math.round(allTasks.filter((t) => t.isDone).reduce((s, t) => s + t.hours, 0) * 10) / 10;
    const passed = hub.exams.filter((e) => e.result === "pass").length;
    const pct = totalHours > 0 ? Math.round((doneHours / totalHours) * 100) : 0;
    return { totalTasks, doneTasks, totalHours, doneHours, passed, pct };
  }, [hub]);

  const toggleTask = useCallback(
    (taskId: string, isDone: boolean, title: string, recordUndo = true) => {
      if (!canEdit) return;
      const prevDone = !isDone;
      const seqKey = `task:${taskId}`;
      const seq = (opSeqRef.current.get(seqKey) || 0) + 1;
      opSeqRef.current.set(seqKey, seq);

      // 1) Instant optimistic UI update
      applyTaskDone(taskId, isDone);

      if (recordUndo) {
        undoStackRef.current.push({ kind: "task", taskId, prevDone, title });
        if (undoStackRef.current.length > 30) undoStackRef.current.shift();
        const label = shortLabel(title);
        showToast(
          "success",
          isDone
            ? lang === "en"
              ? `Completed: "${label}"`
              : `Đã hoàn thành: "${label}"`
            : lang === "en"
              ? `Unchecked: "${label}"`
              : `Đã bỏ đánh dấu: "${label}"`,
          true
        );
      } else {
        showToast("success", lang === "en" ? "Undone." : "Đã hoàn tác.", false);
      }

      // 2) Serialized background persistence (never blocks checkbox)
      setKeySyncing(seqKey, true);
      enqueueOp(seqKey, async () => {
        try {
          const res = await fetch(`/api/hubs/${hub.id}/schedule`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_task", taskId, isDone }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(errBody?.error || "Save failed");
          }
        } catch (err) {
          if (opSeqRef.current.get(seqKey) === seq) {
            applyTaskDone(taskId, prevDone);
            showToast(
              "error",
              err instanceof Error && err.message !== "Save failed"
                ? err.message
                : lang === "en"
                  ? "Failed to save — reverted."
                  : "Không thể lưu thay đổi — đã hoàn tác.",
              false
            );
          }
        } finally {
          if (opSeqRef.current.get(seqKey) === seq) {
            setKeySyncing(seqKey, false);
          }
        }
      });
    },
    [applyTaskDone, canEdit, enqueueOp, hub.id, lang, setKeySyncing, showToast]
  );

  async function togglePublic() {
    if (!canEdit) return;
    const prevVal = hub.isPublic;
    const nextVal = !prevVal;
    // Instant optimistic update
    setHub((prev) => ({ ...prev, isPublic: nextVal }));
    try {
      const res = await fetch(`/api/hubs/${hub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: nextVal }),
      });
      if (!res.ok) throw new Error("Update failed");
      showToast(
        "success",
        nextVal
          ? lang === "en"
            ? "Plan is now public."
            : "Đã chuyển sang công khai."
          : lang === "en"
            ? "Plan is now private."
            : "Đã chuyển sang riêng tư.",
        false
      );
    } catch {
      setHub((prev) => ({ ...prev, isPublic: prevVal }));
      showToast(
        "error",
        lang === "en" ? "Could not update visibility." : "Không thể đổi chế độ hiển thị.",
        false
      );
    }
  }

  async function updateExamResult(examId: string, result: string) {
    if (!canEdit) return;
    const nextResult = result === "pass" || result === "fail" ? result : null;
    const prevResult = hub.exams.find((e) => e.id === examId)?.result ?? null;
    // Instant optimistic update
    setHub((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.id === examId ? { ...ex, result: nextResult } : ex)),
    }));
    try {
      const res = await fetch(`/api/hubs/${hub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examUpdate: { examId, result: nextResult } }),
      });
      if (!res.ok) throw new Error("Update failed");
      showToast(
        "success",
        lang === "en" ? "Goal status updated." : "Đã cập nhật trạng thái mục tiêu.",
        false
      );
    } catch {
      setHub((prev) => ({
        ...prev,
        exams: prev.exams.map((ex) => (ex.id === examId ? { ...ex, result: prevResult } : ex)),
      }));
      showToast(
        "error",
        lang === "en" ? "Could not update status." : "Không thể lưu trạng thái mục tiêu.",
        false
      );
    }
  }

  async function handleReschedule() {
    if (!canEdit) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/hubs/${hub.id}/schedule`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setHub(data.hub);
        setPinnedFocusDayId(getInitialFocusDayId(data.hub));
        undoStackRef.current = [];
        showToast(
          "success",
          lang === "en" ? "Schedule regenerated." : "Đã xếp lại lịch học.",
          false
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    const res = await fetch(`/api/hubs/${hub.id}/schedule`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_task",
        date: taskDate,
        examId: taskExamId,
        title: taskTitle,
        hours: Number(taskHours),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setHub(data.hub);
      setTaskTitle("");
      setOpenAddTask(false);
    }
  }

  const toggleLesson = useCallback(
    (domainId: string, lessonId: string, done: boolean, title: string, recordUndo = true) => {
      if (!canEdit) return;
      const prevDone = !done;
      const seqKey = `lesson:${domainId}:${lessonId}`;
      const queueKey = `domain:${domainId}`;
      const seq = (opSeqRef.current.get(seqKey) || 0) + 1;
      opSeqRef.current.set(seqKey, seq);

      // 1) Instant optimistic UI update
      applyLessonDone(domainId, lessonId, done);

      if (recordUndo) {
        undoStackRef.current.push({ kind: "lesson", domainId, lessonId, prevDone, title });
        if (undoStackRef.current.length > 30) undoStackRef.current.shift();
        const label = shortLabel(title);
        showToast(
          "success",
          done
            ? lang === "en"
              ? `Completed: "${label}"`
              : `Đã hoàn thành: "${label}"`
            : lang === "en"
              ? `Unchecked: "${label}"`
              : `Đã bỏ đánh dấu: "${label}"`,
          true
        );
      } else {
        showToast("success", lang === "en" ? "Undone." : "Đã hoàn tác.", false);
      }

      // 2) Serialize per domain so rapid clicks on lessons never overwrite JSONB
      setKeySyncing(seqKey, true);
      enqueueOp(queueKey, async () => {
        try {
          const res = await fetch(`/api/hubs/${hub.id}/curriculum`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_lesson", domainId, lessonId, done }),
          });
          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(errBody?.error || "Save failed");
          }
        } catch (err) {
          if (opSeqRef.current.get(seqKey) === seq) {
            applyLessonDone(domainId, lessonId, prevDone);
            showToast(
              "error",
              err instanceof Error && err.message !== "Save failed"
                ? err.message
                : lang === "en"
                  ? "Failed to save — reverted."
                  : "Không thể lưu thay đổi — đã hoàn tác.",
              false
            );
          }
        } finally {
          if (opSeqRef.current.get(seqKey) === seq) {
            setKeySyncing(seqKey, false);
          }
        }
      });
    },
    [applyLessonDone, canEdit, enqueueOp, hub.id, lang, setKeySyncing, showToast]
  );

  const handleUndo = useCallback(() => {
    const last = undoStackRef.current.pop();
    if (!last) return;
    if (last.kind === "task") {
      toggleTask(last.taskId, last.prevDone, last.title, false);
    } else {
      toggleLesson(last.domainId, last.lessonId, last.prevDone, last.title, false);
    }
  }, [toggleLesson, toggleTask]);

  useEffect(() => {
    if (!canEdit) return;
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (undoStackRef.current.length === 0) return;
      e.preventDefault();
      handleUndo();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, handleUndo]);

  async function saveNote(domainId: string, note: string) {
    if (!canEdit) return;
    await fetch(`/api/hubs/${hub.id}/curriculum`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_note", domainId, note }),
    });
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(hub, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${hub.slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyShareUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  const focusDay = useMemo(() => {
    if (pinnedFocusDayId) {
      const found = hub.days.find((d) => d.id === pinnedFocusDayId);
      if (found) return found;
    }
    return hub.days.find((d) => d.dayType === "study" && d.tasks.some((t) => !t.isDone)) || hub.days[0];
  }, [hub.days, pinnedFocusDayId]);

  const focusDayAllDone = Boolean(
    focusDay && focusDay.tasks.length > 0 && focusDay.tasks.every((t) => t.isDone)
  );
  const nextIncompleteDay = useMemo(() => {
    if (!focusDay) return null;
    const curIdx = hub.days.findIndex((d) => d.id === focusDay.id);
    return (
      hub.days.slice(curIdx + 1).find((d) => d.dayType === "study" && d.tasks.some((t) => !t.isDone)) ||
      hub.days.find((d) => d.id !== focusDay.id && d.dayType === "study" && d.tasks.some((t) => !t.isDone)) ||
      null
    );
  }, [focusDay, hub.days]);

  const filteredDays = hub.days.filter((day) => {
    if (day.dayType === "exam") {
      if (pendingOnly) return false;
      return examFilter === "all" || day.examId === examFilter;
    }
    if (day.dayType === "rest") {
      return !pendingOnly && examFilter === "all";
    }
    const vis = day.tasks.filter((t) => (examFilter === "all" || t.examId === examFilter) && (!pendingOnly || !t.isDone));
    return vis.length > 0;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
              {getCategoryLabel(hub.category, lang)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)]">
              {hub.isPublic ? (
                <>
                  <Globe className="h-3.5 w-3.5 text-[var(--accent)]" /> {h.publicLabel}
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" /> {h.privateLabel}
                </>
              )}
            </span>
            <span className="text-xs text-[var(--muted)]">@{hub.owner.username}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{hub.title}</h1>
          {hub.description && <p className="text-sm text-[var(--muted)] mt-1 max-w-2xl">{hub.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEdit && (
            <button
              type="button"
              onClick={togglePublic}
              className="btn-secondary rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              {hub.isPublic ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
              <span>{hub.isPublic ? h.makePrivate : h.makePublic}</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyShareUrl}
            className="btn-secondary rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--done-text)]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? h.copied : h.share}</span>
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="btn-secondary rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Tabs with smooth sliding pill */}
      {(() => {
        const wsTabs = [
          { id: "overview" as const, label: h.tabOverview, icon: LayoutGrid },
          { id: "schedule" as const, label: h.tabSchedule, icon: CalendarClock },
          { id: "curriculum" as const, label: h.tabCurriculum, icon: BookOpen },
          { id: "quiz" as const, label: `${h.tabQuiz} (${hub.quizzes.length})`, icon: ClipboardCheck },
        ];
        const wsIdx = Math.max(0, wsTabs.findIndex((item) => item.id === tab));
        return (
          <div
            role="tablist"
            aria-label="Workspace tabs"
            className="grid grid-cols-4 relative w-full sm:w-auto sm:min-w-[480px] rounded-full border border-[var(--border)] p-1 bg-[var(--surface-2)]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full"
              style={{
                width: "calc(25% - 2px)",
                background: "var(--surface)",
                boxShadow: "var(--shadow-sm)",
                transform: `translateX(${wsIdx * 100}%)`,
                transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
            {wsTabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="relative z-10 inline-flex items-center justify-center gap-1.5 rounded-full px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors duration-200 active:scale-[0.97]"
                  style={{ color: active ? "var(--text)" : "var(--muted)" }}
                >
                  <Icon className="h-3.5 w-3.5 hidden sm:inline" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="surface-card p-4">
              <div className="text-xs font-semibold text-[var(--muted)]">
                {isSelfStudy ? h.completedGoals : h.passedExams}
              </div>
              <div className="text-2xl font-bold tabular mt-1">
                {stats.passed}
                <span className="text-sm text-[var(--muted)]">/{hub.exams.length}</span>
              </div>
            </div>
            <div className="surface-card p-4">
              <div className="text-xs font-semibold text-[var(--muted)]">{h.tasks}</div>
              <div className="text-2xl font-bold tabular mt-1">
                {stats.doneTasks}
                <span className="text-sm text-[var(--muted)]">/{stats.totalTasks}</span>
              </div>
            </div>
            <div className="surface-card p-4">
              <div className="text-xs font-semibold text-[var(--muted)]">{h.hours}</div>
              <div className="text-2xl font-bold tabular mt-1">
                {stats.doneHours}
                <span className="text-sm text-[var(--muted)]">/{stats.totalHours}h</span>
              </div>
            </div>
            <div className="surface-card p-4">
              <div className="text-xs font-semibold text-[var(--muted)]">{h.progress}</div>
              <div className="text-2xl font-bold tabular mt-1">{stats.pct}%</div>
            </div>
          </div>

          {focusDay && focusDay.tasks.length > 0 && (
            <section className="surface-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold">{h.focusSession}</h2>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-bold tabular"
                    style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
                  >
                    {focusDay.date}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("schedule")}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {h.seeAllSchedule}
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {focusDay.tasks.map((task) => {
                  const ex = examMap.get(task.examId);
                  const isSyncing = syncingKeys.has(`task:${task.id}`);
                  return (
                    <label
                      key={task.id}
                      className="group flex items-start gap-3 rounded-xl border border-[var(--border)] p-3 cursor-pointer transition-colors duration-150"
                      style={{ background: task.isDone ? "var(--done-bg)" : "var(--bg)" }}
                    >
                      <CheckBox
                        checked={task.isDone}
                        disabled={!canEdit}
                        onChange={(next) => toggleTask(task.id, next, task.title)}
                      />
                      <div className="min-w-0 flex-1 text-sm">
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold mr-2"
                          style={{ background: `color-mix(in srgb, ${ex?.color || "#0F766E"} 15%, transparent)` }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: ex?.color || "#0F766E" }} />
                          {ex?.tag || "EXAM"}
                        </span>
                        <span className={task.isDone ? "line-through text-[var(--muted)]" : ""}>{task.title}</span>
                        <span className="text-xs text-[var(--muted)] ml-1.5 tabular">· {task.hours}h</span>
                        {isSyncing && (
                          <span
                            aria-label="Saving"
                            className="inline-block ml-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse align-middle"
                          />
                        )}
                      </div>
                    </label>
                  );
                })}
                {focusDayAllDone && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                    style={{
                      background: "var(--done-bg)",
                      borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
                      color: "var(--done-text)",
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      <span>
                        {lang === "en"
                          ? "All tasks completed for this session!"
                          : "Đã hoàn thành tất cả bài học của phiên này!"}
                      </span>
                    </span>
                    {nextIncompleteDay && (
                      <button
                        type="button"
                        onClick={() => setPinnedFocusDayId(nextIncompleteDay.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] hover:border-[var(--accent)]"
                      >
                        <span>
                          {lang === "en"
                            ? `Next study day (${nextIncompleteDay.date})`
                            : `Ngày học tiếp theo (${nextIncompleteDay.date})`}
                        </span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold tracking-tight">
              {isSelfStudy ? h.goalsAndProgress : h.examsAndResults}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {hub.exams.map((ex) => {
                const exTasks = hub.days.flatMap((d) => d.tasks).filter((t) => t.examId === ex.id);
                const exDoneH = exTasks.filter((t) => t.isDone).reduce((s, t) => s + t.hours, 0);
                const exTotalH = exTasks.reduce((s, t) => s + t.hours, 0);
                const epct = exTotalH > 0 ? Math.round((exDoneH / exTotalH) * 100) : 0;

                return (
                  <article key={ex.id} className="surface-card p-5 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-bold text-sm tabular">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: ex.color }} />
                        {ex.examDate}
                      </span>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-[var(--surface-2)] text-[var(--muted)]">
                        {ex.tag}
                      </span>
                    </div>
                    <h3 className="text-[15.5px] font-bold leading-snug">{ex.name}</h3>
                    <div className="text-xs text-[var(--muted)]">
                      {ex.examTime ? `${ex.examTime} · ` : ""}
                      {ex.mode === "center" ? h.center : isSelfStudy ? h.selfStudy : h.online}
                    </div>
                    {ex.mapUrl && (
                      <a
                        href={ex.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{ex.locationName || h.viewMap}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 mt-0.5" />
                      </a>
                    )}
                    <div className="mt-auto pt-2 flex flex-col gap-2">
                      <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <span className="block h-full" style={{ width: `${epct}%`, background: ex.color }} />
                      </div>
                      <div className="text-[11.5px] text-[var(--muted)] tabular">
                        {epct}% · {Math.round(exDoneH * 10) / 10}/{Math.round(exTotalH * 10) / 10}h
                      </div>
                      {canEdit && (
                        <select
                          aria-label={`${ex.name}`}
                          value={ex.result || ""}
                          onChange={(e) => updateExamResult(ex.id, e.target.value)}
                          className="input-field py-1.5 text-xs"
                        >
                          <option value="">{isSelfStudy ? h.inProgress : h.notTaken}</option>
                          <option value="pass">{isSelfStudy ? h.completed : h.passed}</option>
                          <option value="fail">{isSelfStudy ? h.needsReview : h.failed}</option>
                        </select>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SCHEDULE */}
      {tab === "schedule" && (
        <div className="flex flex-col gap-4">
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExamFilter("all")}
                className="rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer"
                style={
                  examFilter === "all"
                    ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                    : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                }
              >
                {h.allDays} ({hub.days.length} {h.daysSuffix})
              </button>
              {hub.exams.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setExamFilter(ex.id)}
                  className="rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer"
                  style={
                    examFilter === ex.id
                      ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                      : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                  }
                >
                  {ex.tag}
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] ml-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pendingOnly}
                  onChange={(e) => setPendingOnly(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                <span>{h.pendingOnly}</span>
              </label>
            </div>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOpenAddTask(true)}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> {h.addTask}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReschedule}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                  <span>{h.reschedule}</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {filteredDays.map((day) => {
              if (day.dayType === "exam") {
                const ex = day.examId ? examMap.get(day.examId) : null;
                return (
                  <div
                    key={day.id}
                    className="surface-card p-4 border-l-4 flex flex-col gap-1.5"
                    style={{ borderLeftColor: ex?.color || "var(--accent)" }}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      <span className="tabular">{day.date}</span>
                      <span>· {isSelfStudy ? h.targetDate : h.examDay}: {ex?.name}</span>
                      {ex?.examTime && <span className="text-[var(--accent)]">({ex.examTime})</span>}
                    </div>
                    {ex?.mapUrl && (
                      <a
                        href={ex.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{ex.locationName || h.viewMap}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                );
              }
              if (day.dayType === "rest") {
                return (
                  <div key={day.id} className="rounded-xl bg-[var(--surface-2)] px-4 py-3 text-xs font-medium text-[var(--muted)]">
                    <span className="font-bold tabular mr-2">{day.date}</span>
                    {h.restDay} · {day.restLabel}
                  </div>
                );
              }
              const visTasks = day.tasks.filter(
                (t) => (examFilter === "all" || t.examId === examFilter) && (!pendingOnly || !t.isDone)
              );
              const dayHours = Math.round(visTasks.reduce((s, t) => s + t.hours, 0) * 10) / 10;

              return (
                <div key={day.id} className="surface-card p-4 grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3">
                  <div>
                    <div className="font-bold text-sm tabular">{day.date}</div>
                    <span className="inline-block mt-1 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--muted)] tabular">
                      {dayHours}h
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {visTasks.map((t) => {
                      const ex = examMap.get(t.examId);
                      const isSyncing = syncingKeys.has(`task:${t.id}`);
                      return (
                        <label
                          key={t.id}
                          className="group flex items-start gap-2.5 rounded-xl border border-[var(--border)] p-2.5 text-sm cursor-pointer transition-colors duration-150"
                          style={{ background: t.isDone ? "var(--done-bg)" : "var(--bg)" }}
                        >
                          <CheckBox
                            checked={t.isDone}
                            disabled={!canEdit}
                            onChange={(next) => toggleTask(t.id, next, t.title)}
                          />
                          <div className="flex-1 min-w-0">
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold mr-2"
                              style={{ background: `color-mix(in srgb, ${ex?.color || "#0F766E"} 15%, transparent)` }}
                            >
                              {ex?.tag || "EXAM"}
                            </span>
                            <span className={t.isDone ? "line-through text-[var(--muted)]" : ""}>{t.title}</span>
                            <span className="text-xs text-[var(--muted)] ml-1.5 tabular">· {t.hours}h</span>
                            {isSyncing && (
                              <span
                                aria-label="Saving"
                                className="inline-block ml-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse align-middle"
                              />
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: CURRICULUM */}
      {tab === "curriculum" && (
        <div className="flex flex-col gap-4">
          {hub.domains.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm text-[var(--muted)]">
              {h.emptyCurriculum}
            </div>
          ) : (
            hub.domains.map((dom) => {
              const ex = examMap.get(dom.examId);
              const done = dom.lessons.filter((l) => l.done).length;
              return (
                <details key={dom.id} open className="clean-accordion surface-card overflow-hidden">
                  <summary className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: ex?.color || "var(--accent)" }} />
                      <span className="text-xs font-bold text-[var(--muted)] shrink-0">{ex?.tag}</span>
                      <span className="font-bold text-sm truncate">{dom.title}</span>
                    </div>
                    <span className="text-xs font-bold tabular text-[var(--muted)] shrink-0">
                      {done}/{dom.lessons.length}
                    </span>
                  </summary>
                  <div className="px-4 pb-4 pt-2 border-t border-[var(--border)] flex flex-col gap-3">
                    {dom.resourceUrl && (
                      <a
                        href={dom.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        <span>{dom.resourceLabel || h.openDocs}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {dom.lessons.map((lesson) => {
                        const isSyncing = syncingKeys.has(`lesson:${dom.id}:${lesson.id}`);
                        return (
                          <label
                            key={lesson.id}
                            className="group flex items-start gap-2.5 rounded-lg p-2 text-xs sm:text-sm cursor-pointer hover:bg-[var(--surface-2)] transition-colors duration-150"
                          >
                            <CheckBox
                              size="sm"
                              checked={lesson.done}
                              disabled={!canEdit}
                              onChange={(next) => toggleLesson(dom.id, lesson.id, next, lesson.label)}
                            />
                            <span className={`flex-1 ${lesson.done ? "line-through text-[var(--muted)]" : ""}`}>
                              {lesson.label}
                              {isSyncing && (
                                <span
                                  aria-label="Saving"
                                  className="inline-block ml-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse align-middle"
                                />
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {dom.labDescription && (
                      <div className="rounded-lg bg-[var(--surface-2)] p-3 text-xs text-[var(--muted)]">
                        <strong className="text-[var(--text)]">{h.labTitle}</strong> {dom.labDescription}
                      </div>
                    )}
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-[var(--muted)]">{h.notesLabel}</label>
                      <textarea
                        rows={2}
                        defaultValue={dom.note}
                        disabled={!canEdit}
                        onBlur={(e) => saveNote(dom.id, e.target.value)}
                        placeholder={h.notesPh}
                        className="input-field text-xs"
                      />
                    </div>
                  </div>
                </details>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: QUIZ */}
      {tab === "quiz" && (
        <div className="flex flex-col gap-4">
          {hub.quizzes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {hub.quizzes.length > 1 &&
                  hub.quizzes.map((q, i) => (
                    <button
                      key={q.bank.id}
                      type="button"
                      onClick={() => setActiveQuizIdx(i)}
                      className="rounded-full px-3 py-1.5 text-xs font-semibold border cursor-pointer"
                      style={
                        activeQuizIdx === i
                          ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                          : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                      }
                    >
                      {q.bank.title} ({q.bank.questions.length} câu)
                    </button>
                  ))}
              </div>
              {canEdit && hub.quizzes.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuizImportMode("ai");
                      setOpenQuizImport(true);
                    }}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{lang === "en" ? "AI Quiz" : "Soạn đề AI"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizImportMode("file");
                      setOpenQuizImport(true);
                    }}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{lang === "en" ? "Add quiz" : "Thêm bộ đề"}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {hub.quizzes.length === 0 ? (
            <div className="flex flex-col gap-4">
              {certRecs.isCertHub && (
                <section className="surface-card p-5 flex flex-col gap-4">
                  <div>
                    <h3 className="text-base font-bold tracking-tight">
                      {lang === "en"
                        ? "Recommended practice exam sources"
                        : "Gợi ý nguồn luyện đề chứng chỉ"}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
                      {lang === "en"
                        ? `This roadmap tracks certification exam(s) (${certRecs.vendorLabel}). Practice directly on these free platforms:`
                        : `Lộ trình này là ôn thi chứng chỉ (${certRecs.vendorLabel}) — bạn có thể luyện đề miễn phí ngay tại:`}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {certRecs.sources.map((src) => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 flex flex-col gap-2 hover:border-[var(--accent)] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text)] group-hover:text-[var(--accent)] inline-flex items-center gap-1.5">
                            <span>{src.name}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </span>
                          <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold bg-[var(--accent-soft)] text-[var(--accent)]">
                            {src.badge}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--muted)] leading-relaxed">
                          {lang === "en" ? src.summaryEn : src.summaryVi}
                        </p>
                        {src.examHints.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {src.examHints.map((hint) => (
                              <span
                                key={hint}
                                className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--surface-2)] text-[var(--muted)]"
                              >
                                {hint}
                              </span>
                            ))}
                          </div>
                        )}
                      </a>
                    ))}
                  </div>
                </section>
              )}

              <section className="surface-card p-6 sm:p-8 text-center flex flex-col items-center gap-3">
                <span
                  className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border"
                  style={{
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                    borderColor: "color-mix(in srgb, var(--accent) 22%, transparent)",
                  }}
                >
                  <Upload className="h-5 w-5" />
                </span>
                <h3 className="text-base font-bold tracking-tight">
                  {certRecs.isCertHub
                    ? lang === "en"
                      ? "Or upload your own quiz bank (CSV / DOCX / PDF)"
                      : "Hoặc tải bộ đề trắc nghiệm của riêng bạn (CSV / DOCX / PDF)"
                    : lang === "en"
                      ? "Upload a quiz file from your study material"
                      : "Tải đề kiểm tra từ file tài liệu (CSV / DOCX / PDF)"}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--muted)] max-w-xl leading-relaxed">
                  {lang === "en"
                    ? "Upload a .csv, .docx, .pdf, .txt, .md, or .json file containing questions & answers (free, zero AI hallucinations) to unlock practice mode, timed mock exams, and progress tracking."
                    : "Để đảm bảo chất lượng câu hỏi chính xác & miễn phí ($0), bạn chỉ cần tải lên file .csv, .docx, .pdf, .txt, .md hoặc .json có câu hỏi + đáp án — web tự động dựng bài luyện tập, thi thử tính giờ và lưu tiến độ."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizImportMode("ai");
                          setOpenQuizImport(true);
                        }}
                        className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>
                          {lang === "en"
                            ? "Generate with AI (BYOK)"
                            : "Soạn đề bằng AI (BYOK)"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizImportMode("file");
                          setOpenQuizImport(true);
                        }}
                        className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        <Upload className="h-4 w-4" />
                        <span>
                          {lang === "en"
                            ? "Upload quiz (CSV / DOCX / PDF)"
                            : "Tải file đề (CSV / DOCX / PDF)"}
                        </span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={downloadSampleQuizCsv}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>{lang === "en" ? "Download sample CSV" : "Tải file mẫu CSV"}</span>
                  </button>
                </div>
              </section>
            </div>
          ) : (
            <>
              <QuizRunner
                quiz={hub.quizzes[Math.min(activeQuizIdx, hub.quizzes.length - 1)]}
                hubId={hub.id}
                canEdit={canEdit}
                isLoggedIn={isLoggedIn}
                hasCurriculum={hub.domains.length > 0}
                onQuizImported={(newBank: QuizBank) => {
                  setHub((prev) => ({
                    ...prev,
                    quizzes: [...prev.quizzes, { bank: newBank, progress: null }],
                  }));
                  setActiveQuizIdx(hub.quizzes.length);
                }}
              />
              {certRecs.isCertHub && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span>
                    {lang === "en"
                      ? `Need more ${certRecs.vendorLabel} practice questions?`
                      : `Cần thêm đề luyện ${certRecs.vendorLabel}?`}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-semibold">
                    {certRecs.sources.map((src) => (
                      <a
                        key={src.id}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                      >
                        <span>{src.name}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <QuizImportModal
            open={openQuizImport}
            onClose={() => setOpenQuizImport(false)}
            hubId={hub.id}
            initialMode={quizImportMode}
            hasCurriculum={hub.domains.length > 0}
            onQuizImported={(newBank: QuizBank) => {
              setHub((prev) => ({
                ...prev,
                quizzes: [...prev.quizzes, { bank: newBank, progress: null }],
              }));
              setActiveQuizIdx(hub.quizzes.length);
            }}
          />
        </div>
      )}

      <Modal
        open={openAddTask}
        onClose={() => setOpenAddTask(false)}
        title={h.addTaskTitle}
      >
        <form onSubmit={handleAddTask} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            {h.taskDate}
            <input type="date" required value={taskDate} onChange={(e) => setTaskDate(e.target.value)} className="input-field" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            {isSelfStudy ? h.taskGoal : h.taskExam}
            <select value={taskExamId} onChange={(e) => setTaskExamId(e.target.value)} className="input-field">
              {hub.exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.tag} — {ex.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            {h.taskName}
            <input
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder={h.taskNamePh}
              className="input-field"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            {h.taskHours}
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="12"
              required
              value={taskHours}
              onChange={(e) => setTaskHours(Number(e.target.value))}
              className="input-field tabular"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenAddTask(false)} className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              {h.cancel}
            </button>
            <button type="submit" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              {h.saveTask}
            </button>
          </div>
        </form>
      </Modal>

      {/* Floating Feedback Toast with 1-Click Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium shadow-lg max-w-[calc(100vw-2.5rem)]"
          style={
            toast.kind === "error"
              ? {
                  background: "var(--danger-soft)",
                  borderColor: "var(--danger)",
                  color: "var(--danger)",
                }
              : {
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }
          }
        >
          <span className="truncate max-w-[260px] sm:max-w-[340px]">{toast.text}</span>
          {toast.canUndo && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold shrink-0 cursor-pointer border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)] hover:border-[var(--accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{lang === "en" ? "Undo" : "Hoàn tác"}</span>
            </button>
          )}
          <button
            type="button"
            aria-label={lang === "en" ? "Dismiss" : "Đóng"}
            onClick={() => setToast(null)}
            className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
