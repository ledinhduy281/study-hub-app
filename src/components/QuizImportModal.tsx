"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import { SAMPLE_QUIZ_CSV } from "@/lib/quiz-file-parser";
import type { QuizBank } from "@/types/domain";

export type QuizImportMode = "ai" | "file" | "paste";

const BYOK_STORAGE_KEY = "studyhub_gemini_byok";

interface QuizImportModalProps {
  open: boolean;
  onClose: () => void;
  hubId: string;
  onQuizImported: (bank: QuizBank) => void;
  initialMode?: QuizImportMode;
  hasCurriculum?: boolean;
}

export function downloadSampleQuizCsv() {
  const blob = new Blob([SAMPLE_QUIZ_CSV], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "study-hub-quiz-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export function QuizImportModal({
  open,
  onClose,
  hubId,
  onQuizImported,
  initialMode = "file",
  hasCurriculum = false,
}: QuizImportModalProps) {
  const { lang } = useLang();
  const isEn = lang === "en";
  const fileRef = useRef<HTMLInputElement | null>(null);
  const aiFileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<QuizImportMode>(initialMode);
  const [title, setTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // BYOK Gemini state (never sent to DB; optionally cached in browser localStorage)
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [rememberKey, setRememberKey] = useState(true);
  const [aiSource, setAiSource] = useState<"file" | "text" | "curriculum">(
    hasCurriculum ? "curriculum" : "file"
  );
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [aiText, setAiText] = useState("");
  const [aiCount, setAiCount] = useState(10);
  const [aiDifficulty, setAiDifficulty] = useState<"foundation" | "standard" | "applied">("standard");
  const [aiModel, setAiModel] = useState<"gemini-3.8-flash" | "gemini-3.5-flash-lite">("gemini-3.8-flash");
  const [aiLang, setAiLang] = useState<"vi" | "en" | "auto">(isEn ? "en" : "vi");

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
    setAiSource((prev) => (!hasCurriculum && prev === "curriculum" ? "file" : prev));
    try {
      const saved = window.localStorage.getItem(BYOK_STORAGE_KEY);
      if (saved) setApiKey(saved);
    } catch {
      // ignore storage errors
    }
  }, [hasCurriculum, initialMode, open]);

  function resetFields() {
    setSelectedFile(null);
    setRawText("");
    setAiFile(null);
    setAiText("");
    setTitle("");
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
    if (aiFileRef.current) aiFileRef.current.value = "";
  }

  function clearSavedKey() {
    setApiKey("");
    try {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (mode === "ai") {
        const cleanKey = apiKey.trim();
        if (cleanKey.length < 20) {
          throw new Error(
            isEn
              ? "Please enter your free Gemini API key from Google AI Studio."
              : "Vui lòng nhập Gemini API key miễn phí của bạn (lấy tại Google AI Studio)."
          );
        }
        try {
          if (rememberKey) window.localStorage.setItem(BYOK_STORAGE_KEY, cleanKey);
          else window.localStorage.removeItem(BYOK_STORAGE_KEY);
        } catch {
          // ignore storage errors
        }

        const fd = new FormData();
        fd.set("hubId", hubId);
        fd.set("isPublic", "true");
        if (title.trim()) fd.set("title", title.trim());
        fd.set("count", String(aiCount));
        fd.set("difficulty", aiDifficulty);
        fd.set("model", aiModel);
        fd.set("language", aiLang);

        if (aiSource === "file") {
          if (!aiFile) {
            throw new Error(
              isEn
                ? "Please upload a PDF, DOCX, TXT, MD, or CSV study file."
                : "Vui lòng chọn file tài liệu (.pdf, .docx, .txt, .md hoặc .csv)."
            );
          }
          fd.set("file", aiFile);
        } else if (aiSource === "text") {
          if (aiText.trim().length < 40) {
            throw new Error(
              isEn
                ? "Please paste at least 40 characters of study material."
                : "Vui lòng dán ít nhất 40 ký tự nội dung bài học."
            );
          }
          fd.set("sourceText", aiText.trim());
        } else {
          fd.set("useHubCurriculum", "true");
        }

        const res = await fetch("/api/quizzes/generate-ai", {
          method: "POST",
          headers: { "X-Gemini-Api-Key": cleanKey },
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error ||
              (isEn ? "Could not generate quiz." : "Không thể soạn đề bằng AI lúc này.")
          );
        }
        onQuizImported(data.quiz);
        resetFields();
        onClose();
        return;
      }

      const formData = new FormData();
      formData.set("hubId", hubId);
      formData.set("isPublic", "true");
      if (title.trim()) formData.set("title", title.trim());

      if (mode === "file") {
        if (!selectedFile) {
          throw new Error(
            isEn
              ? "Please choose a .csv, .docx, .pdf, .txt, .md, or .json file."
              : "Vui lòng chọn file .csv, .docx, .pdf, .txt, .md hoặc .json."
          );
        }
        formData.set("file", selectedFile);
      } else {
        if (!rawText.trim()) {
          throw new Error(
            isEn
              ? "Please paste quiz questions or JSON."
              : "Vui lòng dán nội dung câu hỏi hoặc JSON."
          );
        }
        formData.set("rawText", rawText.trim());
      }

      const res = await fetch("/api/quizzes/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isEn ? "Could not import quiz bank." : "Không thể nhập bộ đề trắc nghiệm.")
        );
      }

      onQuizImported(data.quiz);
      resetFields();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to process quiz."
            : "Lỗi xử lý bộ đề trắc nghiệm."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEn ? "Add quiz bank ($0)" : "Thêm bộ đề trắc nghiệm ($0)"}
      subtitle={
        isEn
          ? "Generate with your own free Gemini API key (BYOK) or import CSV, DOCX, PDF, TXT, MD, or JSON."
          : "Soạn đề bằng Gemini API key miễn phí của bạn (BYOK) hoặc tải file CSV, DOCX, PDF, TXT, MD, JSON."
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {/* 3 Mode Tabs */}
        <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1 text-[11.5px] sm:text-xs font-semibold gap-0.5">
          {[
            { id: "ai" as const, icon: Sparkles, label: isEn ? "AI (BYOK)" : "Soạn bằng AI" },
            { id: "file" as const, icon: Upload, label: isEn ? "Upload file" : "Tải file đề" },
            { id: "paste" as const, icon: FileText, label: isEn ? "Paste Q&A" : "Dán câu hỏi" },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = mode === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => {
                  setMode(tabItem.id);
                  setError(null);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 cursor-pointer whitespace-nowrap"
                style={
                  active
                    ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                    : { color: "var(--muted)" }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

        {/* MODE 1: BYOK GEMINI AI GENERATOR */}
        {mode === "ai" && (
          <div className="flex flex-col gap-3">
            {/* API Key Field */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold inline-flex items-center gap-1.5 text-[var(--text)]">
                  <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Gemini API Key (BYOK)</span>
                </label>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  <span>{isEn ? "Get free key" : "Lấy key miễn phí"}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  autoComplete="off"
                  placeholder="AIzaSy..."
                  className="input-field flex-1 font-mono text-xs py-1.5"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? "Hide key" : "Show key"}
                  className="btn-secondary rounded-xl p-2 cursor-pointer"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                {apiKey && (
                  <button
                    type="button"
                    onClick={clearSavedKey}
                    title={isEn ? "Clear saved key" : "Xóa key"}
                    className="btn-secondary rounded-xl p-2 cursor-pointer text-[var(--danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberKey}
                    onChange={(e) => setRememberKey(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>
                    {isEn ? "Remember in this browser only" : "Lưu trên trình duyệt này (localStorage)"}
                  </span>
                </label>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--done-text)]">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{isEn ? "Never stored on server" : "Không lưu trên server"}</span>
                </span>
              </div>
            </div>

            {/* Source Picker */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "file" as const, icon: Upload, label: isEn ? "Upload doc" : "Tải tài liệu" },
                { id: "text" as const, icon: FileText, label: isEn ? "Paste notes" : "Dán nội dung" },
                ...(hasCurriculum
                  ? [{ id: "curriculum" as const, icon: BookOpen, label: isEn ? "This hub's curriculum" : "Chương mục lộ trình" }]
                  : []),
              ].map((s) => {
                const Icon = s.icon;
                const active = aiSource === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setAiSource(s.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer"
                    style={
                      active
                        ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-text)" }
                        : { background: "var(--bg)", borderColor: "var(--border)", color: "var(--muted)" }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>

            {aiSource === "file" && (
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-4 text-center cursor-pointer hover:border-[var(--accent)] transition-colors">
                <Upload className="h-5 w-5 text-[var(--accent)]" />
                <div className="text-xs font-semibold text-[var(--text)]">
                  {aiFile
                    ? `${aiFile.name} (${Math.max(1, Math.round(aiFile.size / 1024))} KB)`
                    : isEn
                      ? "Choose .pdf, .docx, .txt, .md, or .csv (max 4 MB)"
                      : "Chọn tài liệu .pdf, .docx, .txt, .md hoặc .csv (≤ 4 MB)"}
                </div>
                <input
                  ref={aiFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.csv,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  onChange={(e) => {
                    setAiFile(e.target.files?.[0] || null);
                    setError(null);
                  }}
                />
              </label>
            )}

            {aiSource === "text" && (
              <textarea
                rows={4}
                value={aiText}
                onChange={(e) => setAiText(e.target.value)}
                placeholder={
                  isEn
                    ? "Paste lecture notes, guideline excerpts, or chapter text..."
                    : "Dán nội dung bài học, tóm tắt chương hoặc guideline để AI soạn câu hỏi bám sát..."
                }
                className="input-field text-xs"
              />
            )}

            {aiSource === "curriculum" && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--muted)]">
                {isEn
                  ? "Gemini will read this roadmap's chapters, lessons, labs, and your saved notes to generate focused practice questions."
                  : "Gemini sẽ đọc toàn bộ chương mục, danh sách bài học, bài tập và ghi chú của lộ trình này để soạn đề bám sát."}
              </div>
            )}

            {/* Compact Generation Settings */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--muted)]">
                {isEn ? "Questions" : "Số câu"}
                <select
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="input-field py-1.5 text-xs"
                >
                  <option value={5}>5 câu</option>
                  <option value={10}>10 câu</option>
                  <option value={15}>15 câu</option>
                  <option value={20}>20 câu</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--muted)]">
                {isEn ? "Difficulty" : "Độ khó"}
                <select
                  value={aiDifficulty}
                  onChange={(e) => setAiDifficulty(e.target.value as typeof aiDifficulty)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="foundation">{isEn ? "Foundation" : "Cơ bản"}</option>
                  <option value="standard">{isEn ? "Standard" : "Trung bình"}</option>
                  <option value="applied">{isEn ? "Scenario" : "Khó · Tình huống"}</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--muted)]">
                {isEn ? "Model" : "Model"}
                <select
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value as typeof aiModel)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="gemini-3.8-flash">Gemini 3.8 Flash</option>
                  <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-[var(--muted)]">
                {isEn ? "Language" : "Ngôn ngữ"}
                <select
                  value={aiLang}
                  onChange={(e) => setAiLang(e.target.value as typeof aiLang)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                  <option value="auto">{isEn ? "Match doc" : "Theo tài liệu"}</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {/* Shared Optional Title */}
        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
          {isEn ? "Quiz title (optional)" : "Tên bộ đề (tùy chọn)"}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isEn ? "e.g., Chapter 1 Review Quiz" : "VD: Đề ôn tập Chương 1"
            }
            className="input-field text-xs sm:text-sm py-1.5"
          />
        </label>

        {/* MODE 2: FILE UPLOAD */}
        {mode === "file" && (
          <div className="flex flex-col gap-2.5">
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-6 text-center cursor-pointer hover:border-[var(--accent)] transition-colors">
              <FileSpreadsheet className="h-7 w-7 text-[var(--accent)]" strokeWidth={1.7} />
              <div className="text-xs sm:text-sm font-semibold text-[var(--text)]">
                {selectedFile
                  ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                  : isEn
                    ? "Click to select .csv, .docx, .pdf, .txt, .md or .json"
                    : "Bấm để chọn file .csv, .docx, .pdf, .txt, .md hoặc .json"}
              </div>
              <div className="text-[11px] text-[var(--muted)]">
                {isEn
                  ? "Text-based PDFs only (not scanned images). Max 4 MB."
                  : "PDF có văn bản (không phải ảnh scan). Tối đa 4 MB."}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.docx,.pdf,.txt,.md,.json,text/csv,application/pdf,application/json,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setError(null);
                }}
              />
            </label>

            <button
              type="button"
              onClick={downloadSampleQuizCsv}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer self-start"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isEn ? "Download sample CSV template" : "Tải file mẫu CSV (mở bằng Excel)"}</span>
            </button>
          </div>
        )}

        {/* MODE 3: PASTE Q&A / JSON */}
        {mode === "paste" && (
          <textarea
            rows={8}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={
              isEn
                ? `Q1. Which protocol encrypts HTTP traffic?\nA. FTP\nB. HTTPS\nC. Telnet\nAnswer: B\nExplanation: HTTPS uses TLS/SSL.`
                : `Câu 1: Giao thức nào mã hóa kết nối web an toàn?\nA. HTTP\nB. HTTPS\nC. FTP\nD. Telnet\nĐáp án: B\nGiải thích: HTTPS dùng TLS/SSL.\n\n(Hoặc dán CSV / JSON theo định dạng chuẩn)`
            }
            className="input-field font-mono text-xs"
          />
        )}

        {mode !== "ai" && (
          <details className="clean-accordion rounded-xl border border-[var(--border)] bg-[var(--bg)] overflow-hidden">
            <summary className="px-3.5 py-2 text-xs font-semibold text-[var(--muted)] cursor-pointer">
              {isEn ? "Supported formats guide" : "Xem hướng dẫn định dạng file đề"}
            </summary>
            <div className="px-3.5 pb-3 pt-2 border-t border-[var(--border)] text-[11.5px] text-[var(--muted)] flex flex-col gap-2">
              <div>
                <strong className="text-[var(--text)]">CSV (Excel / Google Sheets):</strong>{" "}
                <code>question, option_a, option_b, option_c, option_d, answer, explanation, domain</code>
                {" · "}
                {isEn ? 'Multiple answers: "A,C"' : 'Chọn nhiều đáp án: "A,C"'}
              </div>
              <div>
                <strong className="text-[var(--text)]">DOCX / PDF / TXT:</strong>
                <pre className="mt-1 rounded-lg bg-[var(--surface-2)] p-2 font-mono text-[10.5px] overflow-x-auto text-[var(--text)]">
{`Câu 1: Nội dung câu hỏi?
A. Đáp án 1
B. Đáp án 2
C. Đáp án 3
Đáp án: B
Giải thích: Lý do ngắn gọn (tùy chọn)`}
                </pre>
              </div>
            </div>
          </details>
        )}

        {error && (
          <div
            className="rounded-lg px-3 py-2 text-xs font-medium"
            style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            {isEn ? "Cancel" : "Hủy"}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {mode === "ai" && <Sparkles className="h-3.5 w-3.5" />}
            <span>
              {submitting
                ? mode === "ai"
                  ? isEn
                    ? "Generating quiz (10–25s)..."
                    : "AI đang soạn đề (10–25 giây)..."
                  : isEn
                    ? "Parsing & saving..."
                    : "Đang xử lý & lưu..."
                : mode === "ai"
                  ? isEn
                    ? `Generate ${aiCount} questions`
                    : `Soạn ${aiCount} câu bằng AI`
                  : isEn
                    ? "Import quiz"
                    : "Lưu bộ đề"}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
