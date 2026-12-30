"use client";

import { useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Upload } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useLang } from "@/components/LanguageProvider";
import { SAMPLE_QUIZ_CSV } from "@/lib/quiz-file-parser";
import type { QuizBank } from "@/types/domain";

interface QuizImportModalProps {
  open: boolean;
  onClose: () => void;
  hubId: string;
  onQuizImported: (bank: QuizBank) => void;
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
}: QuizImportModalProps) {
  const { lang } = useLang();
  const isEn = lang === "en";
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<"file" | "paste">("file");
  const [title, setTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function resetState() {
    setSelectedFile(null);
    setRawText("");
    setTitle("");
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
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
      resetState();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to parse quiz file."
            : "Lỗi đọc file đề trắc nghiệm."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEn ? "Import quiz bank (Free)" : "Tải / Nhập bộ đề trắc nghiệm ($0)"}
      subtitle={
        isEn
          ? "Upload CSV, DOCX, PDF, TXT, MD, or JSON (max 4 MB) — runs practice & timed mock exams instantly."
          : "Hỗ trợ CSV, DOCX, PDF, TXT, MD hoặc JSON (≤ 4 MB) — tự động hiển thị bài luyện tập & thi thử tính giờ."
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("file");
              setError(null);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 cursor-pointer"
            style={
              mode === "file"
                ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                : { color: "var(--muted)" }
            }
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isEn ? "Upload file" : "Tải file đề"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("paste");
              setError(null);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 cursor-pointer"
            style={
              mode === "paste"
                ? { background: "var(--surface)", color: "var(--text)", boxShadow: "var(--shadow-sm)" }
                : { color: "var(--muted)" }
            }
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{isEn ? "Paste Q&A / JSON" : "Dán câu hỏi / JSON"}</span>
          </button>
        </div>

        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
          {isEn ? "Quiz title (optional)" : "Tên bộ đề (tùy chọn)"}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isEn ? "e.g., Chapter 1 Review Quiz" : "VD: Đề ôn tập Chương 1"
            }
            className="input-field text-xs sm:text-sm"
          />
        </label>

        {mode === "file" ? (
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

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={downloadSampleQuizCsv}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isEn ? "Download sample CSV template" : "Tải file mẫu CSV (mở bằng Excel)"}</span>
              </button>
            </div>
          </div>
        ) : (
          <textarea
            rows={9}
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
            className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? isEn
                ? "Parsing & saving..."
                : "Đang xử lý & lưu..."
              : isEn
                ? "Import quiz"
                : "Lưu bộ đề"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
