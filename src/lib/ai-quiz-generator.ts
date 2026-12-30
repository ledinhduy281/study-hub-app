import { GoogleGenAI } from "@google/genai";
import { parseQuizImport, type ParsedQuizImport } from "@/lib/quiz-engine";

export const ALLOWED_AI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
] as const;

export type AiQuizModel = (typeof ALLOWED_AI_MODELS)[number];
export type AiQuizDifficulty = "foundation" | "standard" | "applied";
export type AiQuizLanguage = "vi" | "en" | "auto";

export const MAX_AI_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_AI_SOURCE_CHARS = 45000;

const AI_QUIZ_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Concise quiz title reflecting the study material.",
    },
    description: {
      type: "string",
      description: "Short 1-sentence summary of what the quiz tests.",
    },
    questions: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        properties: {
          domain: {
            type: "string",
            description: "Short topic/chapter name from the material.",
          },
          questionType: {
            type: "string",
            enum: ["single", "multi"],
            description: "Use 'multi' only when 2+ options are clearly required.",
          },
          question: {
            type: "string",
            description: "Clear, unambiguous exam question grounded in the source material.",
          },
          options: {
            type: "array",
            minItems: 4,
            maxItems: 4,
            items: {
              type: "object",
              properties: {
                key: { type: "string", enum: ["A", "B", "C", "D"] },
                text: { type: "string" },
              },
              required: ["key", "text"],
            },
          },
          answer: {
            type: "array",
            minItems: 1,
            items: { type: "string", enum: ["A", "B", "C", "D"] },
            description: "List of correct option keys.",
          },
          explanation: {
            type: "string",
            description: "Concise explanation citing the key concept from the source material.",
          },
        },
        required: ["domain", "questionType", "question", "options", "answer", "explanation"],
      },
    },
  },
  required: ["title", "description", "questions"],
};

interface RawGeneratedQuestion {
  domain?: unknown;
  questionType?: unknown;
  question?: unknown;
  options?: unknown;
  answer?: unknown;
  explanation?: unknown;
}

export function normalizeGeneratedQuizPayload(
  rawObj: unknown,
  fallbackTitle = "Bộ đề soạn bằng AI"
): ParsedQuizImport {
  if (!rawObj || typeof rawObj !== "object") {
    throw new Error("Phản hồi AI không phải đối tượng JSON hợp lệ.");
  }

  const root = rawObj as {
    title?: unknown;
    description?: unknown;
    questions?: unknown;
  };

  if (!Array.isArray(root.questions) || root.questions.length === 0) {
    throw new Error("AI không trả về câu hỏi nào. Hãy cung cấp nội dung tài liệu chi tiết hơn.");
  }

  const normalizedQuestions = root.questions.map((item, idx) => {
    const q = (item || {}) as RawGeneratedQuestion;
    const options: Record<string, string> = {};

    if (Array.isArray(q.options)) {
      for (const opt of q.options) {
        if (!opt || typeof opt !== "object") continue;
        const o = opt as { key?: unknown; text?: unknown };
        const k = String(o.key || "").trim().toUpperCase();
        const t = String(o.text || "").trim();
        if (k && t) options[k] = t;
      }
    } else if (q.options && typeof q.options === "object") {
      for (const [k, v] of Object.entries(q.options as Record<string, unknown>)) {
        const key = k.trim().toUpperCase();
        const val = String(v || "").trim();
        if (key && val) options[key] = val;
      }
    }

    const answerList = Array.isArray(q.answer)
      ? [
          ...new Set(
            q.answer.map((a) => String(a || "").trim().toUpperCase()).filter(Boolean)
          ),
        ].sort()
      : [];

    return {
      id: `Q${idx + 1}`,
      label: `Q${idx + 1}`,
      source: "ai-byok",
      domain: String(q.domain || "General").trim() || "General",
      questionType:
        q.questionType === "multi" || answerList.length > 1 ? "multi" : "single",
      question: String(q.question || "").trim(),
      options,
      answer: answerList,
      explanation: String(q.explanation || "").trim(),
    };
  });

  const title =
    typeof root.title === "string" && root.title.trim().length > 0
      ? root.title.trim().slice(0, 120)
      : fallbackTitle;

  const description =
    typeof root.description === "string" && root.description.trim().length > 0
      ? root.description.trim().slice(0, 260)
      : `${normalizedQuestions.length} câu hỏi được tạo bằng Gemini (BYOK) từ tài liệu học.`;

  return parseQuizImport(
    {
      title,
      description,
      questions: normalizedQuestions,
    },
    fallbackTitle
  );
}

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase().trim();
  const idx = lower.lastIndexOf(".");
  return idx >= 0 ? lower.slice(idx) : "";
}

export async function extractStudyTextFromUpload(
  buffer: Buffer,
  fileName: string
): Promise<string> {
  if (!buffer || buffer.byteLength === 0) {
    throw new Error("File tài liệu đang trống.");
  }
  if (buffer.byteLength > MAX_AI_UPLOAD_BYTES) {
    throw new Error("File vượt quá giới hạn 4 MB. Vui lòng tách nhỏ hoặc dán đoạn cần ôn.");
  }

  const ext = getExtension(fileName);
  if (ext === ".pdf") {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    const text = Array.isArray(result.text) ? result.text.join("\n") : String(result.text || "");
    if (text.trim().length < 40) {
      throw new Error(
        "Không trích xuất đủ văn bản từ PDF (có thể là ảnh scan). Vui lòng dùng PDF có chữ hoặc dán nội dung."
      );
    }
    return text.trim();
  }

  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || "").trim();
    if (text.length < 40) {
      throw new Error("File DOCX không có đủ nội dung văn bản để soạn đề.");
    }
    return text;
  }

  if (ext === ".txt" || ext === ".md" || ext === ".csv") {
    const text = buffer.toString("utf8").trim();
    if (text.length < 40) {
      throw new Error("Nội dung file quá ngắn (cần tối thiểu 40 ký tự).");
    }
    return text;
  }

  throw new Error("Chỉ hỗ trợ tài liệu .pdf, .docx, .txt, .md hoặc .csv (tối đa 4 MB).");
}

function mapGeminiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err || "");
  if (/API_KEY_INVALID|API key not valid|401|403|PERMISSION_DENIED/i.test(msg)) {
    return new Error(
      "Gemini API key không hợp lệ hoặc không có quyền truy cập. Kiểm tra lại key tại Google AI Studio."
    );
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return new Error(
      "API key của bạn tạm hết quota/giới hạn phút (HTTP 429). Vui lòng chờ ít giây hoặc đổi sang Gemini 3.5 Flash-Lite."
    );
  }
  if (/timeout|ETIMEDOUT|aborted/i.test(msg)) {
    return new Error(
      "Quá thời gian chờ phản hồi từ Gemini. Hãy giảm số câu hỏi (VD: 5–10 câu) hoặc rút gọn tài liệu."
    );
  }
  return new Error(
    "Không thể tạo đề từ Gemini lúc này. Vui lòng kiểm tra kết nối mạng, API key hoặc thử lại."
  );
}

export async function generateQuizWithGeminiByok(params: {
  apiKey: string;
  model: AiQuizModel;
  sourceText: string;
  count: number;
  difficulty: AiQuizDifficulty;
  language: AiQuizLanguage;
  titleHint?: string;
}): Promise<ParsedQuizImport> {
  const cleanKey = params.apiKey.trim();
  if (cleanKey.length < 20) {
    throw new Error("Gemini API key chưa đúng định dạng.");
  }

  const safeCount = Math.min(20, Math.max(5, Math.round(params.count || 10)));
  const trimmedSource = params.sourceText.trim().slice(0, MAX_AI_SOURCE_CHARS);
  if (trimmedSource.length < 40) {
    throw new Error("Nội dung tài liệu quá ngắn (cần tối thiểu 40 ký tự).");
  }

  const diffGuide: Record<AiQuizDifficulty, string> = {
    foundation: "Core definitions, terminology, and direct recall concepts.",
    standard: "Conceptual understanding, comparisons, and practical reasoning.",
    applied: "Realistic scenario-based application and nuanced distractors.",
  };

  const langGuide: Record<AiQuizLanguage, string> = {
    vi: "Write ALL questions, options, domain names, title, description, and explanations in natural Vietnamese (keeping proper technical/medical English terms where standard).",
    en: "Write ALL questions, options, domain names, title, description, and explanations in clear English.",
    auto: "Match the primary language of the provided study material.",
  };

  const systemInstruction = [
    "You are an expert educator and exam writer.",
    "Generate high-quality multiple-choice quiz questions grounded STRICTLY in the provided study material.",
    "Do NOT invent facts contradicting the source material.",
    "Every question must have exactly 4 plausible options labeled A, B, C, D.",
    "Use 'single' for most questions, and at most ~20% 'multi' (2 correct answers) where clearly stated in the question stem (e.g., 'Chọn 2' / 'Select 2').",
    "Avoid trivial wording, 'All of the above', or 'None of the above'.",
    `Difficulty focus: ${diffGuide[params.difficulty]}`,
    `Language rule: ${langGuide[params.language]}`,
  ].join("\n");

  const prompt = [
    `Create exactly ${safeCount} quiz questions from the study material below.`,
    params.titleHint ? `Preferred quiz title: ${params.titleHint}` : "",
    "--- STUDY MATERIAL START ---",
    trimmedSource,
    "--- STUDY MATERIAL END ---",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const client = new GoogleGenAI({ apiKey: cleanKey });
    const interaction = await client.interactions.create({
      model: params.model,
      store: false,
      system_instruction: systemInstruction,
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: AI_QUIZ_JSON_SCHEMA,
      },
    });

    const outputText = interaction.output_text || "";
    if (!outputText.trim()) {
      throw new Error("Gemini trả về nội dung rỗng.");
    }

    const parsedJson = JSON.parse(outputText);
    return normalizeGeneratedQuizPayload(
      parsedJson,
      params.titleHint || "Bộ đề soạn bằng AI (Gemini)"
    );
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Gemini trả về")) throw err;
    if (err instanceof Error && err.message.startsWith("AI không trả về")) throw err;
    if (err instanceof Error && err.message.startsWith("Phản hồi AI")) throw err;
    throw mapGeminiError(err);
  }
}
