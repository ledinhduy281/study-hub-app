import { describe, expect, it } from "vitest";
import { answersMatch, gradeExamSubmission, parseQuizImport } from "@/lib/quiz-engine";
import dp700Bank from "@/lib/data/dp700-bank.json";

describe("quiz-engine (AC-07, AC-09)", () => {
  it("grades single and multi-select questions accurately", () => {
    expect(answersMatch(["C"], ["C"])).toBe(true);
    expect(answersMatch(["B", "A"], ["A", "B"])).toBe(true);
    expect(answersMatch(["A"], ["A", "B"])).toBe(false);
    expect(answersMatch([], ["A"])).toBe(false);
  });

  it("validates and imports the full 55-question DP-700 JSON bank", () => {
    const imported = parseQuizImport(dp700Bank);
    expect(imported.questions).toHaveLength(55);
    expect(imported.caseStudies.CS1?.sections).toHaveLength(4);
    expect(imported.passThreshold).toBe(70);
  });

  it("computes domain breakdown and 70% pass threshold", () => {
    const imported = parseQuizImport(dp700Bank);
    const subset = imported.questions.slice(0, 10);
    const answers: Record<string, string[]> = {};
    // Answer 7 right, 3 wrong => 70% PASS
    subset.forEach((q, idx) => {
      answers[q.id] = idx < 7 ? q.answer : ["Z"];
    });
    const resPass = gradeExamSubmission(subset, answers, 300, 70);
    expect(resPass.summary.correct).toBe(7);
    expect(resPass.summary.pct).toBe(70);
    expect(resPass.summary.passed).toBe(true);
    expect(resPass.wrongIds).toHaveLength(3);

    // Answer 6 right => 60% FAIL
    answers[subset[6].id] = ["Z"];
    const resFail = gradeExamSubmission(subset, answers, 300, 70);
    expect(resFail.summary.pct).toBe(60);
    expect(resFail.summary.passed).toBe(false);
  });

  it("rejects invalid JSON banks with answer keys missing from options", () => {
    expect(() =>
      parseQuizImport({
        questions: [
          {
            id: "BAD-1",
            question: "Sample invalid question?",
            options: { A: "Yes", B: "No" },
            answer: ["D"],
          },
        ],
      })
    ).toThrow();
  });
});
