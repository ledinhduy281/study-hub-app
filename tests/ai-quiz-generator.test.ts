import { describe, expect, it } from "vitest";
import {
  ALLOWED_AI_MODELS,
  normalizeGeneratedQuizPayload,
} from "@/lib/ai-quiz-generator";

describe("ai-quiz-generator", () => {
  it("only exposes current Gemini 3.x models (no deprecated 1.5/2.0/2.5)", () => {
    expect(ALLOWED_AI_MODELS).toEqual([
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ]);
    for (const model of ALLOWED_AI_MODELS) {
      expect(model).not.toMatch(/1\.5|2\.0|2\.5/);
    }
  });

  it("normalizes array options and supports single + multi-select questions", () => {
    const raw = {
      title: "AWS SAA Check",
      description: "Quick review",
      questions: [
        {
          domain: "Storage",
          questionType: "single",
          question: "Which service provides S3 object versioning?",
          options: [
            { key: "A", text: "Amazon S3" },
            { key: "B", text: "AWS IAM" },
            { key: "C", text: "Amazon VPC" },
            { key: "D", text: "Route 53" },
          ],
          answer: ["a"],
          explanation: "Versioning is a built-in S3 feature.",
        },
        {
          domain: "Compute",
          questionType: "multi",
          question: "Which two services are serverless?",
          options: [
            { key: "A", text: "AWS Lambda" },
            { key: "B", text: "Amazon EC2" },
            { key: "C", text: "Amazon DynamoDB" },
            { key: "D", text: "Dedicated Host" },
          ],
          answer: ["C", "A", "A"],
          explanation: "Lambda and DynamoDB require no server provisioning.",
        },
      ],
    };

    const parsed = normalizeGeneratedQuizPayload(raw, "Fallback");
    expect(parsed.title).toBe("AWS SAA Check");
    expect(parsed.questions).toHaveLength(2);
    expect(parsed.questions[0].id).toBe("Q1");
    expect(parsed.questions[0].answer).toEqual(["A"]);
    expect(parsed.questions[0].options.A).toBe("Amazon S3");
    expect(parsed.questions[0].source).toBe("ai-byok");
    expect(parsed.questions[1].questionType).toBe("multi");
    expect(parsed.questions[1].answer).toEqual(["A", "C"]);
  });

  it("rejects answers not present in options", () => {
    const raw = {
      title: "Broken Quiz",
      questions: [
        {
          domain: "General",
          questionType: "single",
          question: "Sample question?",
          options: [
            { key: "A", text: "Opt A" },
            { key: "B", text: "Opt B" },
          ],
          answer: ["D"],
          explanation: "",
        },
      ],
    };

    expect(() => normalizeGeneratedQuizPayload(raw, "Fallback")).toThrow(
      /không tồn tại trong options/
    );
  });

  it("rejects empty question list", () => {
    expect(() => normalizeGeneratedQuizPayload({ title: "Empty", questions: [] })).toThrow(
      /không trả về câu hỏi/
    );
  });
});
