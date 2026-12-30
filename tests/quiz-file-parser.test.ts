import { describe, expect, it } from "vitest";
import {
  SAMPLE_QUIZ_CSV,
  parseQuizCsv,
  parseQuizStructuredText,
} from "@/lib/quiz-file-parser";
import { getCertPracticeRecommendations } from "@/lib/cert-resources";

describe("parseQuizCsv", () => {
  it("parses the bundled sample CSV including multi-select answers", () => {
    const res = parseQuizCsv(SAMPLE_QUIZ_CSV, "Sample");
    expect(res.questions).toHaveLength(3);
    expect(res.questions[0].answer).toEqual(["B"]);
    expect(res.questions[0].questionType).toBe("single");
    expect(res.questions[1].answer).toEqual(["A", "C"]);
    expect(res.questions[1].questionType).toBe("multi");
    expect(res.questions[2].domain).toBe("Phương pháp học");
  });

  it("supports Vietnamese headers, semicolon delimiter, and quoted commas", () => {
    const csv = [
      'câu hỏi;A;B;C;đáp án;giải thích;chương',
      '"Mạng nào bao gồm VPC, subnet?";Local;Cloud;LAN;B;"VPC là mạng ảo trên cloud";Networking',
    ].join("\n");
    const res = parseQuizCsv(csv);
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].question).toContain("VPC, subnet");
    expect(res.questions[0].answer).toEqual(["B"]);
    expect(res.questions[0].domain).toBe("Networking");
  });

  it("rejects CSV missing answer column with actionable Vietnamese message", () => {
    const csv = "question,option_a,option_b\nTest?,Yes,No";
    expect(() => parseQuizCsv(csv)).toThrow(/Thiếu cột đáp án/);
  });
});

describe("parseQuizStructuredText", () => {
  it("parses Vietnamese document questions with domain header and explanation", () => {
    const doc = `
Chương 1: Tim mạch
Câu 1: Triệu chứng điển hình của đau thắt ngực là gì?
A. Đau sau xương ức lan tay trái
B. Đau cổ chân
C. Ho khan kéo dài
Đáp án: A
Giải thích: Cơn đau do thiếu máu cơ tim thường lan lên vai/tay trái.
`;
    const res = parseQuizStructuredText(doc, "Đề Nội khoa");
    expect(res.questions).toHaveLength(1);
    expect(res.questions[0].domain).toBe("Tim mạch");
    expect(res.questions[0].answer).toEqual(["A"]);
    expect(res.questions[0].explanation).toContain("thiếu máu cơ tim");
  });

  it("parses English questions with multi-select Answer and inline PDF options", () => {
    const doc = `
Q1. Which two AWS services are serverless?
A. AWS Lambda   B. Amazon EC2
C. Amazon DynamoDB   D. Dedicated Host
Answer: A, C
`;
    const res = parseQuizStructuredText(doc, "AWS Quiz");
    expect(res.questions).toHaveLength(1);
    expect(Object.keys(res.questions[0].options)).toEqual(["A", "B", "C", "D"]);
    expect(res.questions[0].answer).toEqual(["A", "C"]);
    expect(res.questions[0].questionType).toBe("multi");
  });

  it("errors clearly when answers are missing", () => {
    const doc = `
Câu 1: Thủ đô Việt Nam?
A. Hà Nội
B. TP.HCM
`;
    expect(() => parseQuizStructuredText(doc)).toThrow(/thiếu dòng đáp án/);
  });
});

describe("getCertPracticeRecommendations", () => {
  const baseExam = {
    id: "e1",
    hubId: "h1",
    examDate: "2027-02-01",
    examTime: null,
    locationName: null,
    mapUrl: null,
    color: "#0F766E",
    mode: "online" as const,
    result: null,
    estHours: 10,
    links: [],
    position: 0,
  };

  it("returns false for self-study GOAL hubs", () => {
    const res = getCertPracticeRecommendations({
      title: "Nội khoa 30 ngày",
      category: "medicine",
      exams: [{ ...baseExam, name: "Mục tiêu", code: "GOAL", tag: "GOAL" }],
    });
    expect(res.isCertHub).toBe(false);
    expect(res.sources).toHaveLength(0);
  });

  it("matches AWS, Azure/DP-700, Databricks, Google Cloud, and Claude to verified CertSafari paths", () => {
    const cases: Array<{ title: string; code: string; expectedUrl: string }> = [
      { title: "AWS SAA Sprint", code: "SAA-C03", expectedUrl: "https://www.certsafari.com/aws/" },
      { title: "Fabric DP-700", code: "DP-700", expectedUrl: "https://www.certsafari.com/azure/" },
      { title: "Databricks DE Pro", code: "DE-PRO", expectedUrl: "https://www.certsafari.com/databricks/" },
      { title: "GCP PCA", code: "PCA", expectedUrl: "https://www.certsafari.com/google/" },
      { title: "Claude CCDV-F", code: "CCDV-F", expectedUrl: "https://www.certsafari.com/anthropic/" },
    ];
    for (const c of cases) {
      const res = getCertPracticeRecommendations({
        title: c.title,
        category: "cloud",
        exams: [{ ...baseExam, name: c.title, code: c.code, tag: c.code }],
      });
      expect(res.isCertHub).toBe(true);
      expect(res.sources[0].url).toBe(c.expectedUrl);
      expect(res.sources[1].url).toBe("https://www.examprepper.co/");
    }
  });
});
