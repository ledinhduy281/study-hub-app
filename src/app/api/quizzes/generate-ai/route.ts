import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import {
  createQuizBank,
  getHubBySlugOrId,
  getHubMeta,
} from "@/lib/data/repository";
import {
  ALLOWED_AI_MODELS,
  extractStudyTextFromUpload,
  generateQuizWithGeminiByok,
  type AiQuizDifficulty,
  type AiQuizLanguage,
  type AiQuizModel,
} from "@/lib/ai-quiz-generator";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALLOWED_DIFFICULTIES = new Set<AiQuizDifficulty>([
  "foundation",
  "standard",
  "applied",
]);
const ALLOWED_LANGUAGES = new Set<AiQuizLanguage>(["vi", "en", "auto"]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    // BYOK key comes strictly via header — never logged, never stored on server/DB
    const apiKey = (request.headers.get("x-gemini-api-key") || "").trim();
    if (!apiKey || apiKey.length < 20) {
      return NextResponse.json(
        {
          error:
            "Vui lòng nhập Gemini API key miễn phí của bạn (lấy tại Google AI Studio).",
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const hubIdRaw = String(formData.get("hubId") || "").trim();
    const titleHint = String(formData.get("title") || "").trim() || undefined;
    const rawCount = Number(formData.get("count") || 10);
    const count = Number.isFinite(rawCount) ? Math.min(20, Math.max(5, Math.round(rawCount))) : 10;

    const rawDiff = String(formData.get("difficulty") || "standard") as AiQuizDifficulty;
    const difficulty: AiQuizDifficulty = ALLOWED_DIFFICULTIES.has(rawDiff)
      ? rawDiff
      : "standard";

    const rawLang = String(formData.get("language") || "vi") as AiQuizLanguage;
    const language: AiQuizLanguage = ALLOWED_LANGUAGES.has(rawLang) ? rawLang : "vi";

    const rawModel = String(formData.get("model") || "gemini-3.8-flash");
    const model: AiQuizModel = (ALLOWED_AI_MODELS as readonly string[]).includes(rawModel)
      ? (rawModel as AiQuizModel)
      : "gemini-3.8-flash";

    const isPublicRaw = String(formData.get("isPublic") || "true").toLowerCase();
    const isPublic = isPublicRaw !== "false" && isPublicRaw !== "0";

    let resolvedHubId: string | null = null;
    if (hubIdRaw) {
      const meta = await getHubMeta(hubIdRaw);
      if (!meta) {
        return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
      }
      if (meta.ownerId !== user.id && user.role !== "admin") {
        return NextResponse.json(
          { error: "Không có quyền tạo bộ đề cho lộ trình này." },
          { status: 403 }
        );
      }
      resolvedHubId = meta.id;
    }

    const fileEntry = formData.get("file");
    const sourceTextEntry = String(formData.get("sourceText") || "").trim();
    const useHubCurriculum = String(formData.get("useHubCurriculum") || "") === "true";

    let sourceText = "";
    if (fileEntry && typeof fileEntry !== "string" && fileEntry.size > 0) {
      const buf = Buffer.from(await fileEntry.arrayBuffer());
      sourceText = await extractStudyTextFromUpload(buf, fileEntry.name || "material.txt");
    } else if (sourceTextEntry) {
      sourceText = sourceTextEntry;
    } else if (useHubCurriculum && resolvedHubId) {
      const hub = await getHubBySlugOrId(resolvedHubId, user.id);
      if (!hub) {
        return NextResponse.json({ error: "Không tải được nội dung lộ trình." }, { status: 404 });
      }
      const chunks: string[] = [
        `Study Hub: ${hub.title}`,
        hub.description ? `Description: ${hub.description}` : "",
        ...hub.exams.map((e) => `Goal/Exam: ${e.name} (${e.code})`),
        ...hub.domains.map((d) => {
          const lessonList = d.lessons.map((l) => `- ${l.label}`).join("\n");
          return [
            `\n## ${d.title}`,
            lessonList,
            d.labDescription ? `Lab/Practice: ${d.labDescription}` : "",
            d.note ? `Learner Notes: ${d.note}` : "",
          ]
            .filter(Boolean)
            .join("\n");
        }),
      ];
      sourceText = chunks.filter(Boolean).join("\n").trim();
    }

    if (sourceText.trim().length < 40) {
      return NextResponse.json(
        {
          error:
            "Nội dung nguồn quá ngắn (cần tối thiểu 40 ký tự). Hãy tải file tài liệu, dán bài học hoặc chọn chương mục lộ trình.",
        },
        { status: 400 }
      );
    }

    const parsed = await generateQuizWithGeminiByok({
      apiKey,
      model,
      sourceText,
      count,
      difficulty,
      language,
      titleHint,
    });

    const bank = await createQuizBank(user, resolvedHubId, parsed, isPublic);
    return NextResponse.json(
      { quiz: bank, questionCount: parsed.questions.length, model },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
