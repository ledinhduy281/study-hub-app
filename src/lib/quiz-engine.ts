import { z } from "zod";
import type { CaseStudy, ExamAttemptSummary, QuizQuestion } from "@/types/domain";

export const DEFAULT_PASS_THRESHOLD = 70;

export const QuizQuestionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).optional(),
  source: z.string().optional(),
  caseStudy: z.string().optional(),
  domain: z.string().min(1).default("general"),
  questionType: z.enum(["single", "multi"]).optional(),
  question: z.string().min(3),
  code: z.string().optional(),
  options: z.record(z.string().min(1), z.string().min(1)).refine(
    (obj) => Object.keys(obj).length >= 2,
    { message: "Mỗi câu hỏi cần ít nhất 2 lựa chọn đáp án." }
  ),
  answer: z.array(z.string().min(1)).min(1),
  videoUrl: z.string().url().optional(),
  videoNote: z.string().optional(),
  explanation: z.string().default(""),
}).superRefine((q, ctx) => {
  for (const key of q.answer) {
    if (!(key in q.options)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Đáp án "${key}" của câu ${q.id} không tồn tại trong options.`,
      });
    }
  }
});

export const CaseStudySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  sections: z.array(
    z.object({
      heading: z.string().min(1),
      body: z.string().min(1),
    })
  ),
});

export const QuizBankImportSchema = z.object({
  meta: z
    .object({
      title: z.string().min(1).optional(),
      description: z.string().optional(),
      playlistUrl: z.string().url().optional(),
      sourceUrl: z.string().url().optional(),
      passThreshold: z.number().min(10).max(100).optional(),
    })
    .optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  sourceUrl: z.string().url().optional(),
  passThreshold: z.number().min(10).max(100).optional(),
  caseStudies: z.record(z.string(), CaseStudySchema).optional(),
  questions: z.array(QuizQuestionSchema).min(1, "Cần ít nhất 1 câu hỏi trong file JSON."),
});

export interface ParsedQuizImport {
  title: string;
  description: string;
  sourceUrl: string | null;
  passThreshold: number;
  caseStudies: Record<string, CaseStudy>;
  questions: QuizQuestion[];
}

export function parseQuizImport(raw: unknown, fallbackTitle = "Bộ đề trắc nghiệm tùy chỉnh"): ParsedQuizImport {
  const parsed = QuizBankImportSchema.parse(raw);

  // Deduplicate IDs strictly
  const seen = new Set<string>();
  const questions: QuizQuestion[] = parsed.questions.map((q, idx) => {
    if (seen.has(q.id)) {
      throw new Error(`Mã câu hỏi bị trùng: "${q.id}".`);
    }
    seen.add(q.id);
    const normalizedAns = [...new Set(q.answer)].sort();
    return {
      id: q.id,
      label: q.label || `Q${idx + 1}`,
      source: q.source || "custom",
      caseStudy: q.caseStudy,
      domain: q.domain,
      questionType: q.questionType || (normalizedAns.length > 1 ? "multi" : "single"),
      question: q.question,
      code: q.code,
      options: q.options,
      answer: normalizedAns,
      videoUrl: q.videoUrl,
      videoNote: q.videoNote,
      explanation: q.explanation,
    };
  });

  return {
    title: parsed.title || parsed.meta?.title || fallbackTitle,
    description:
      parsed.description ||
      parsed.meta?.description ||
      `${questions.length} câu hỏi được nhập từ JSON.`,
    sourceUrl: parsed.sourceUrl || parsed.meta?.sourceUrl || parsed.meta?.playlistUrl || null,
    passThreshold: parsed.passThreshold ?? parsed.meta?.passThreshold ?? DEFAULT_PASS_THRESHOLD,
    caseStudies: parsed.caseStudies || {},
    questions,
  };
}

export function answersMatch(selected: string[] | undefined, correct: string[]): boolean {
  if (!Array.isArray(selected) || selected.length !== correct.length) return false;
  const s = [...new Set(selected)].sort();
  const c = [...new Set(correct)].sort();
  return s.length === c.length && s.every((v, i) => v === c[i]);
}

export function gradeExamSubmission(
  questions: QuizQuestion[],
  answers: Record<string, string[]>,
  durationSec: number,
  passThreshold = DEFAULT_PASS_THRESHOLD
): {
  summary: ExamAttemptSummary;
  wrongIds: string[];
} {
  let correct = 0;
  const wrongIds: string[] = [];
  const domainBreakdown: Record<string, { total: number; correct: number }> = {};

  for (const q of questions) {
    if (!domainBreakdown[q.domain]) {
      domainBreakdown[q.domain] = { total: 0, correct: 0 };
    }
    domainBreakdown[q.domain].total += 1;

    if (answersMatch(answers[q.id], q.answer)) {
      correct += 1;
      domainBreakdown[q.domain].correct += 1;
    } else {
      wrongIds.push(q.id);
    }
  }

  const total = questions.length;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

  return {
    summary: {
      id: `attempt-${Date.now()}`,
      date: new Date().toISOString(),
      total,
      correct,
      pct,
      passed: pct >= passThreshold,
      durationSec: Math.max(0, Math.round(durationSec)),
      domainBreakdown,
    },
    wrongIds,
  };
}
