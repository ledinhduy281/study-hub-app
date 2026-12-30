"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  RotateCcw,
  Search,
  Shuffle,
  Star,
  Upload,
} from "lucide-react";
import { answersMatch, gradeExamSubmission } from "@/lib/quiz-engine";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import type { QuizBank, QuizProgress } from "@/types/domain";

interface QuizRunnerProps {
  quiz: { bank: QuizBank; progress: QuizProgress | null };
  hubId: string;
  canEdit: boolean;
  isLoggedIn: boolean;
  onQuizImported: (bank: QuizBank) => void;
}

const DOMAIN_COLORS = ["#4b8cf5", "#0F766E", "#d97706", "#e66b50", "#8b5cf6"];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function QuizRunner({
  quiz,
  hubId,
  canEdit,
  isLoggedIn,
  onQuizImported,
}: QuizRunnerProps) {
  const { t } = useLang();
  const qz = t.quiz;
  const bank = quiz.bank;
  const [answers, setAnswers] = useState<Record<string, string[]>>(quiz.progress?.answers || {});
  const [wrongIds, setWrongIds] = useState<string[]>(quiz.progress?.wrongIds || []);
  const [bookmarks, setBookmarks] = useState<string[]>(quiz.progress?.bookmarks || []);

  const [mode, setMode] = useState<"practice" | "exam" | "review">("practice");
  const [domainFilter, setDomainFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [shuffle, setShuffle] = useState(false);
  const [shuffledIds, setShuffledIds] = useState<string[]>(() => bank.questions.map((q) => q.id));
  const [index, setIndex] = useState(0);
  const [multiDraft, setMultiDraft] = useState<Record<string, string[]>>({});
  const [reviewSubFilter, setReviewSubFilter] = useState<"all" | "wrong" | "bookmarked">("all");

  // Exam mode state
  const [examPreset, setExamPreset] = useState({
    count: Math.min(20, bank.questions.length),
    minutes: Math.min(25, Math.max(5, Math.ceil(bank.questions.length * 1.2))),
  });
  const [examActive, setExamActive] = useState<{
    status: "active" | "done";
    qIds: string[];
    answers: Record<string, string[]>;
    index: number;
    secondsLeft: number;
    totalSeconds: number;
    onlyWrong: boolean;
  } | null>(null);

  // Import JSON modal state
  const [openImport, setOpenImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Reset internal state when switching quiz bank
  useEffect(() => {
    setAnswers(quiz.progress?.answers || {});
    setWrongIds(quiz.progress?.wrongIds || []);
    setBookmarks(quiz.progress?.bookmarks || []);
    setShuffledIds(bank.questions.map((q) => q.id));
    setIndex(0);
    setExamActive(null);
  }, [bank.id, bank.questions, quiz.progress]);

  // Countdown timer
  useEffect(() => {
    if (!examActive || examActive.status !== "active") return;
    const t = setInterval(() => {
      setExamActive((prev) => {
        if (!prev || prev.status !== "active") return prev;
        if (prev.secondsLeft <= 1) {
          return { ...prev, secondsLeft: 0, status: "done" };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [examActive?.status]);

  const domains = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of bank.questions) {
      map.set(q.domain, (map.get(q.domain) || 0) + 1);
    }
    return [...map.entries()];
  }, [bank.questions]);

  const qMap = useMemo(() => new Map(bank.questions.map((q) => [q.id, q])), [bank.questions]);

  const practiceList = useMemo(() => {
    const base = shuffle
      ? shuffledIds.map((id) => qMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
      : bank.questions;
    const kw = search.trim().toLowerCase();
    return base.filter((q) => {
      if (domainFilter !== "all" && q.domain !== domainFilter) return false;
      if (sourceFilter === "cs" && !q.caseStudy) return false;
      if (sourceFilter === "shorts" && q.source !== "shorts") return false;
      if (kw) {
        const hay = `${q.id} ${q.label} ${q.question} ${q.code || ""} ${q.explanation} ${Object.values(q.options).join(" ")}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [bank.questions, domainFilter, qMap, search, shuffle, shuffledIds, sourceFilter]);

  const reviewIds = useMemo(() => new Set([...wrongIds, ...bookmarks]), [bookmarks, wrongIds]);
  const reviewList = useMemo(() => {
    return bank.questions.filter((q) => {
      const w = wrongIds.includes(q.id);
      const b = bookmarks.includes(q.id);
      if (reviewSubFilter === "wrong") return w;
      if (reviewSubFilter === "bookmarked") return b;
      return w || b;
    });
  }, [bank.questions, bookmarks, reviewSubFilter, wrongIds]);

  const activeList = mode === "review" ? reviewList : practiceList;
  const safeIndex = Math.max(0, Math.min(index, Math.max(0, activeList.length - 1)));
  const currentQ = activeList[safeIndex];

  async function persist(payload: Record<string, unknown>) {
    if (!isLoggedIn) return;
    try {
      await fetch(`/api/quizzes/${bank.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      // keep optimistic UI
    }
  }

  function submitStudyAnswer(qId: string, selected: string[]) {
    const q = qMap.get(qId);
    if (!q || selected.length === 0) return;
    const normalized = [...new Set(selected)].sort();
    setAnswers((prev) => ({ ...prev, [qId]: normalized }));
    const ok = answersMatch(normalized, q.answer);
    setWrongIds((prev) => {
      const set = new Set(prev);
      if (ok) set.delete(qId);
      else set.add(qId);
      return [...set];
    });
    setMultiDraft((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
    void persist({ action: "answer", questionId: qId, selected: normalized });
  }

  function retryQuestion(qId: string) {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
    void persist({ action: "clear_answer", questionId: qId });
  }

  function toggleBookmark(qId: string) {
    const has = bookmarks.includes(qId);
    const next = has ? bookmarks.filter((x) => x !== qId) : [...bookmarks, qId];
    setBookmarks(next);
    void persist({ action: "bookmark", questionId: qId, bookmarked: !has });
  }

  function startExam() {
    const ids = [...bank.questions.map((q) => q.id)]
      .sort(() => Math.random() - 0.5)
      .slice(0, examPreset.count);
    const totalSeconds = examPreset.minutes * 60;
    setExamActive({
      status: "active",
      qIds: ids,
      answers: {},
      index: 0,
      secondsLeft: totalSeconds,
      totalSeconds,
      onlyWrong: false,
    });
  }

  function finishExam() {
    if (!examActive || examActive.status !== "active") return;
    const subset = examActive.qIds.map((id) => qMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const { wrongIds: newWrong } = gradeExamSubmission(
      subset,
      examActive.answers,
      examActive.totalSeconds - examActive.secondsLeft,
      bank.passThreshold
    );
    setWrongIds((prev) => [...new Set([...prev, ...newWrong])]);
    setExamActive({ ...examActive, status: "done" });
    void persist({
      action: "exam_submit",
      answers: examActive.answers,
      durationSec: examActive.totalSeconds - examActive.secondsLeft,
      questionIds: examActive.qIds,
    });
  }

  async function handleImportQuiz(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setImportError(null);
    try {
      const parsedJson = JSON.parse(importText);
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hubId, isPublic: true, rawBank: parsedJson }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "File JSON đề thi không hợp lệ.");
      onQuizImported(data.quiz);
      setOpenImport(false);
      setImportText("");
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Lỗi đọc JSON.");
    } finally {
      setImporting(false);
    }
  }

  const doneKeys = Object.keys(answers);
  const correctCount = doneKeys.filter((id) => {
    const q = qMap.get(id);
    return q && answersMatch(answers[id], q.answer);
  }).length;
  const accuracy = doneKeys.length ? `${Math.round((correctCount / doneKeys.length) * 100)}%` : "—";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold tracking-tight">{bank.title}</h3>
          <p className="text-xs sm:text-sm text-[var(--muted)] mt-0.5">{bank.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => setOpenImport(true)}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{qz.importJson}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Đặt lại toàn bộ tiến độ bộ đề này?")) return;
              setAnswers({});
              setWrongIds([]);
              setBookmarks([]);
              setExamActive(null);
              void persist({ action: "reset" });
            }}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{qz.reset}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="surface-card p-3.5">
          <div className="text-xs text-[var(--muted)] font-semibold">{qz.done}</div>
          <div className="text-xl font-bold tabular mt-1">
            {doneKeys.length}
            <span className="text-sm text-[var(--muted)] font-semibold">/{bank.questions.length}</span>
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-xs text-[var(--muted)] font-semibold">{qz.accuracy}</div>
          <div className="text-xl font-bold tabular mt-1">{accuracy}</div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-xs text-[var(--muted)] font-semibold">{qz.saved}</div>
          <div className="text-xl font-bold tabular mt-1">{bookmarks.length}</div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-xs text-[var(--muted)] font-semibold">{qz.toReview}</div>
          <div className="text-xl font-bold tabular mt-1">{reviewIds.size}</div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex self-start items-center gap-0.5 rounded-full border border-[var(--border)] p-1 bg-[var(--surface-2)]">
        {[
          { id: "practice", label: `${qz.modePractice} (${practiceList.length})` },
          { id: "exam", label: qz.modeExam },
          { id: "review", label: `${qz.modeReview} (${reviewIds.size})` },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id as "practice" | "exam" | "review");
              setIndex(0);
            }}
            className="rounded-full px-3 sm:px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={
              mode === m.id
                ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                : { color: "var(--muted)" }
            }
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* PRACTICE & REVIEW */}
      {(mode === "practice" || mode === "review") && (
        <div className="flex flex-col gap-4">
          {mode === "practice" ? (
            <div className="surface-card p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tất cả nguồn" },
                  ...(Object.keys(bank.caseStudies || {}).length > 0
                    ? [{ id: "cs", label: "Case Study" }]
                    : []),
                  { id: "shorts", label: "Shorts" },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSourceFilter(s.id);
                      setIndex(0);
                    }}
                    className="rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer"
                    style={
                      sourceFilter === s.id
                        ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                        : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                    }
                  >
                    {s.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setDomainFilter("all");
                    setIndex(0);
                  }}
                  className="rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer"
                  style={
                    domainFilter === "all"
                      ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                      : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                  }
                >
                  Tất cả domain
                </button>
                {domains.map(([d, count], i) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDomainFilter(d);
                      setIndex(0);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer"
                    style={
                      domainFilter === d
                        ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                        : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: domainFilter === d ? "currentColor" : DOMAIN_COLORS[i % DOMAIN_COLORS.length] }}
                    />
                    {d} ({count})
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setIndex(0);
                    }}
                    placeholder="Tìm từ khóa (VD: lakehouse, KQL, S3...)"
                    className="input-field pl-9"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !shuffle;
                    setShuffle(next);
                    if (next) setShuffledIds([...bank.questions.map((q) => q.id)].sort(() => Math.random() - 0.5));
                    setIndex(0);
                  }}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  style={shuffle ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
                >
                  <Shuffle className="h-3.5 w-3.5" /> Trộn câu
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: `Tất cả (${reviewIds.size})` },
                { id: "wrong", label: `Câu sai (${wrongIds.length})` },
                { id: "bookmarked", label: `Đã lưu (${bookmarks.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setReviewSubFilter(f.id as "all" | "wrong" | "bookmarked");
                    setIndex(0);
                  }}
                  className="rounded-full px-3 py-1.5 text-xs font-semibold border cursor-pointer"
                  style={
                    reviewSubFilter === f.id
                      ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                      : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {!currentQ ? (
            <div className="surface-card p-8 text-center text-sm text-[var(--muted)]">
              Chưa có câu hỏi nào khớp điều kiện lọc.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_240px] gap-4 items-start">
              <article className="surface-card p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-bold tabular"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      {currentQ.label}
                    </span>
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold border border-[var(--border)] text-[var(--muted)]">
                      {currentQ.domain}
                    </span>
                    {currentQ.questionType === "multi" && (
                      <span
                        className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: "var(--today-soft)", color: "var(--today-text)" }}
                      >
                        Chọn {currentQ.answer.length} đáp án
                      </span>
                    )}
                    <span className="text-xs text-[var(--muted)] font-semibold tabular">
                      Câu {safeIndex + 1}/{activeList.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(currentQ.id)}
                    className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                    style={
                      bookmarks.includes(currentQ.id)
                        ? { background: "var(--today-soft)", color: "var(--today-text)" }
                        : undefined
                    }
                  >
                    <Star className={`h-3.5 w-3.5 ${bookmarks.includes(currentQ.id) ? "fill-current" : ""}`} />
                    <span>{bookmarks.includes(currentQ.id) ? "Đã lưu" : "Lưu"}</span>
                  </button>
                </div>

                {currentQ.caseStudy && bank.caseStudies[currentQ.caseStudy] && (
                  <details className="clean-accordion rounded-xl border border-[var(--border)] overflow-hidden" style={{ background: "var(--info-soft)" }}>
                    <summary className="px-3.5 py-2.5 text-xs font-bold" style={{ color: "var(--info-text)" }}>
                      {bank.caseStudies[currentQ.caseStudy].title} (nhấn để xem bối cảnh)
                    </summary>
                    <div className="bg-[var(--surface)] px-3.5 py-3 flex flex-col gap-2 text-xs text-[var(--muted)] border-t border-[var(--border)]">
                      {bank.caseStudies[currentQ.caseStudy].sections.map((s, i) => (
                        <div key={i}>
                          <strong className="text-[var(--text)] block">{s.heading}</strong>
                          <span>{s.body}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <p className="text-[15.5px] font-semibold leading-relaxed">{currentQ.question}</p>
                {currentQ.code && (
                  <pre className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs font-mono overflow-x-auto">
                    <code>{currentQ.code}</code>
                  </pre>
                )}

                <div className="flex flex-col gap-2">
                  {Object.entries(currentQ.options).map(([key, text]) => {
                    const graded = Boolean(answers[currentQ.id]);
                    const picked = graded ? answers[currentQ.id].includes(key) : (multiDraft[currentQ.id] || []).includes(key);
                    const isAns = currentQ.answer.includes(key);

                    let style: React.CSSProperties = {
                      background: "var(--bg)",
                      borderColor: "var(--border)",
                    };
                    let badge = "";
                    if (graded) {
                      if (picked && isAns) {
                        style = { background: "var(--done-bg)", borderColor: "var(--done-text)" };
                        badge = "Đúng";
                      } else if (picked && !isAns) {
                        style = { background: "var(--danger-soft)", borderColor: "var(--danger)" };
                        badge = "Sai";
                      } else if (!picked && isAns) {
                        style = { background: "var(--done-bg)", borderColor: "var(--done-text)", borderStyle: "dashed" };
                        badge = "Đáp án đúng";
                      }
                    } else if (picked) {
                      style = { background: "var(--accent-soft)", borderColor: "var(--accent)" };
                    }

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={graded}
                        onClick={() => {
                          if (currentQ.questionType === "multi") {
                            const cur = new Set(multiDraft[currentQ.id] || []);
                            if (cur.has(key)) cur.delete(key);
                            else cur.add(key);
                            setMultiDraft((prev) => ({ ...prev, [currentQ.id]: [...cur].sort() }));
                          } else {
                            submitStudyAnswer(currentQ.id, [key]);
                          }
                        }}
                        className="w-full text-left rounded-xl border p-3 flex items-start gap-3 text-sm cursor-pointer disabled:cursor-default transition-colors"
                        style={style}
                      >
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center border text-xs font-bold shrink-0 ${
                            currentQ.questionType === "multi" ? "rounded-md" : "rounded-full"
                          }`}
                          style={
                            picked
                              ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                              : { background: "var(--surface)", borderColor: "var(--border-strong)" }
                          }
                        >
                          {key}
                        </span>
                        <span className="flex-1 min-w-0 leading-snug">{text}</span>
                        {badge && (
                          <span
                            className="text-[11px] font-bold shrink-0"
                            style={{ color: badge === "Sai" ? "var(--danger)" : "var(--done-text)" }}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {currentQ.questionType === "multi" && !answers[currentQ.id] && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--muted)]">
                      Đang chọn: {(multiDraft[currentQ.id] || []).length}/{currentQ.answer.length}
                    </span>
                    <button
                      type="button"
                      disabled={(multiDraft[currentQ.id] || []).length === 0}
                      onClick={() => submitStudyAnswer(currentQ.id, multiDraft[currentQ.id] || [])}
                      className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Kiểm tra đáp án
                    </button>
                  </div>
                )}

                {answers[currentQ.id] && (
                  <div
                    className="rounded-xl border p-4 flex flex-col gap-2 text-sm"
                    style={
                      answersMatch(answers[currentQ.id], currentQ.answer)
                        ? { background: "var(--done-bg)", borderColor: "color-mix(in srgb, var(--done-text) 25%, transparent)" }
                        : { background: "var(--danger-soft)", borderColor: "color-mix(in srgb, var(--danger) 25%, transparent)" }
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="font-bold text-xs sm:text-sm"
                        style={{
                          color: answersMatch(answers[currentQ.id], currentQ.answer)
                            ? "var(--done-text)"
                            : "var(--danger)",
                        }}
                      >
                        {answersMatch(answers[currentQ.id], currentQ.answer)
                          ? `Chính xác! Đáp án: ${currentQ.answer.join(", ")}`
                          : `Chưa chính xác · Đáp án đúng: ${currentQ.answer.join(", ")}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => retryQuestion(currentQ.id)}
                        className="btn-secondary rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      >
                        Làm lại
                      </button>
                    </div>
                    <p className="text-[13px] leading-relaxed text-[var(--text)]">{currentQ.explanation}</p>
                    {currentQ.videoUrl && (
                      <a
                        href={currentQ.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline pt-1"
                      >
                        <span>Xem video gốc {currentQ.videoNote ? `(${currentQ.videoNote})` : ""}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                  <button
                    type="button"
                    disabled={safeIndex === 0}
                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                    className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Câu trước
                  </button>
                  <button
                    type="button"
                    disabled={safeIndex >= activeList.length - 1}
                    onClick={() => setIndex((i) => Math.min(activeList.length - 1, i + 1))}
                    className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Câu tiếp
                  </button>
                </div>
              </article>

              <aside className="surface-card p-3.5">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold">Bản đồ câu hỏi</span>
                  <span className="text-xs text-[var(--muted)] tabular">{safeIndex + 1}/{activeList.length}</span>
                </div>
                <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5">
                  {activeList.map((item, i) => {
                    const ans = answers[item.id];
                    const ok = ans && answersMatch(ans, item.answer);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setIndex(i)}
                        className="h-8 rounded-lg border text-xs font-semibold tabular cursor-pointer relative"
                        style={{
                          background: ans ? (ok ? "var(--done-bg)" : "var(--danger-soft)") : "var(--bg)",
                          borderColor: i === safeIndex ? "var(--accent)" : "var(--border)",
                          color: ans ? (ok ? "var(--done-text)" : "var(--danger)") : "var(--muted)",
                          outline: i === safeIndex ? "2px solid var(--accent)" : "none",
                        }}
                      >
                        {i + 1}
                        {bookmarks.includes(item.id) && (
                          <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-[var(--today)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </aside>
            </div>
          )}
        </div>
      )}

      {/* EXAM MODE */}
      {mode === "exam" && (
        <div>
          {!examActive && (
            <div className="surface-card p-6 max-w-xl flex flex-col gap-4">
              <div>
                <h4 className="text-lg font-bold">Thi thử có tính giờ</h4>
                <p className="text-xs sm:text-sm text-[var(--muted)] mt-1">
                  Ẩn đáp án cho đến khi nộp bài · Ngưỡng đạt: <strong>{bank.passThreshold}%</strong>.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { count: Math.min(20, bank.questions.length), minutes: 25 },
                  { count: Math.min(45, bank.questions.length), minutes: 55 },
                  { count: bank.questions.length, minutes: 65 },
                ]
                  .filter((v, i, arr) => arr.findIndex((x) => x.count === v.count) === i)
                  .map((p) => (
                    <button
                      key={p.count}
                      type="button"
                      onClick={() => setExamPreset(p)}
                      className="rounded-xl border p-3 text-left cursor-pointer"
                      style={
                        examPreset.count === p.count
                          ? { background: "var(--accent-soft)", borderColor: "var(--accent)" }
                          : { background: "var(--bg)", borderColor: "var(--border)" }
                      }
                    >
                      <div className="text-sm font-bold tabular">{p.count} câu</div>
                      <div className="text-xs text-[var(--muted)] tabular">{p.minutes} phút</div>
                    </button>
                  ))}
              </div>
              <button
                type="button"
                onClick={startExam}
                className="btn-primary self-start rounded-xl px-5 py-2 text-sm font-semibold cursor-pointer"
              >
                Bắt đầu thi thử
              </button>
            </div>
          )}

          {examActive && examActive.status === "active" && (() => {
            const q = qMap.get(examActive.qIds[examActive.index]);
            if (!q) return null;
            const picked = examActive.answers[q.id] || [];
            return (
              <div className="flex flex-col gap-4">
                <div className="surface-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tabular bg-[var(--surface-2)]">
                      <Clock className="h-3.5 w-3.5" />
                      {formatClock(examActive.secondsLeft)}
                    </span>
                    <span className="text-xs text-[var(--muted)] tabular">
                      Câu {examActive.index + 1}/{examActive.qIds.length} · Đã chọn {Object.values(examActive.answers).filter((a) => a.length > 0).length}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setExamActive(null)}
                      className="btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={finishExam}
                      className="btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Nộp bài
                    </button>
                  </div>
                </div>

                <article className="surface-card p-5 flex flex-col gap-4">
                  <p className="text-[15.5px] font-semibold leading-relaxed">{q.question}</p>
                  {q.code && (
                    <pre className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs font-mono overflow-x-auto">
                      <code>{q.code}</code>
                    </pre>
                  )}
                  <div className="flex flex-col gap-2">
                    {Object.entries(q.options).map(([key, text]) => {
                      const sel = picked.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setExamActive((prev) => {
                              if (!prev) return prev;
                              const nextAns = { ...prev.answers };
                              if (q.questionType === "multi") {
                                const set = new Set(nextAns[q.id] || []);
                                if (set.has(key)) set.delete(key);
                                else set.add(key);
                                nextAns[q.id] = [...set].sort();
                              } else {
                                nextAns[q.id] = [key];
                              }
                              return { ...prev, answers: nextAns };
                            });
                          }}
                          className="w-full text-left rounded-xl border p-3 flex items-start gap-3 text-sm cursor-pointer"
                          style={
                            sel
                              ? { background: "var(--accent-soft)", borderColor: "var(--accent)" }
                              : { background: "var(--bg)", borderColor: "var(--border)" }
                          }
                        >
                          <span className="font-bold text-xs px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)]">
                            {key}
                          </span>
                          <span>{text}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-between pt-3 border-t border-[var(--border)]">
                    <button
                      type="button"
                      disabled={examActive.index === 0}
                      onClick={() => setExamActive((p) => (p ? { ...p, index: p.index - 1 } : p))}
                      className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Câu trước
                    </button>
                    <button
                      type="button"
                      disabled={examActive.index >= examActive.qIds.length - 1}
                      onClick={() => setExamActive((p) => (p ? { ...p, index: p.index + 1 } : p))}
                      className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Câu tiếp
                    </button>
                  </div>
                </article>
              </div>
            );
          })()}

          {examActive && examActive.status === "done" && (() => {
            const subset = examActive.qIds.map((id) => qMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
            const { summary } = gradeExamSubmission(
              subset,
              examActive.answers,
              examActive.totalSeconds - examActive.secondsLeft,
              bank.passThreshold
            );
            return (
              <div className="surface-card p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl font-bold tabular">
                      {summary.correct}/{summary.total}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold"
                      style={
                        summary.passed
                          ? { background: "var(--done-bg)", color: "var(--done-text)" }
                          : { background: "var(--danger-soft)", color: "var(--danger)" }
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {summary.passed ? `ĐẠT · ${summary.pct}%` : `CHƯA ĐẠT · ${summary.pct}%`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExamActive(null)}
                    className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Làm đề mới
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {Object.entries(summary.domainBreakdown).map(([dom, st]) => {
                    const dpct = st.total ? Math.round((st.correct / st.total) * 100) : 0;
                    return (
                      <div key={dom} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex flex-col gap-1.5">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>{dom}</span>
                          <span className="tabular">{st.correct}/{st.total} ({dpct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                          <span className="block h-full bg-[var(--accent)]" style={{ width: `${dpct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      <Modal
        open={openImport}
        onClose={() => setOpenImport(false)}
        title="Import bộ đề trắc nghiệm (JSON)"
        subtitle="Dán JSON theo định dạng { title, questions: [{ id, domain, question, options, answer, explanation }] }"
      >
        <form onSubmit={handleImportQuiz} className="flex flex-col gap-3">
          <textarea
            rows={10}
            required
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={`{\n  "title": "AWS SAA Quick Quiz",\n  "questions": [\n    {\n      "id": "Q1",\n      "domain": "Security",\n      "question": "Which service stores database credentials securely?",\n      "options": { "A": "Secrets Manager", "B": "S3" },\n      "answer": ["A"],\n      "explanation": "AWS Secrets Manager hỗ trợ mã hóa & tự động rotate secrets."\n    }\n  ]\n}`}
            className="input-field font-mono text-xs"
          />
          {importError && (
            <div className="rounded-lg px-3 py-2 text-xs font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
              {importError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenImport(false)} className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              Hủy
            </button>
            <button type="submit" disabled={importing} className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
              {importing ? "Đang kiểm tra & lưu..." : "Lưu bộ đề"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
