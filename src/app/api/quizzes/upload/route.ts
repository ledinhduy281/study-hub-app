import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { createQuizBank, getHubMeta } from "@/lib/data/repository";
import { parseQuizImport } from "@/lib/quiz-engine";
import {
  parseQuizCsv,
  parseQuizStructuredText,
  parseUploadedQuizFile,
} from "@/lib/quiz-file-parser";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const formData = await request.formData();

    const hubIdRaw = String(formData.get("hubId") || "").trim();
    const titleRaw = String(formData.get("title") || "").trim();
    const isPublicRaw = String(formData.get("isPublic") || "true").toLowerCase();
    const isPublic = isPublicRaw !== "false" && isPublicRaw !== "0";

    let resolvedHubId: string | null = null;
    if (hubIdRaw) {
      const meta = await getHubMeta(hubIdRaw);
      if (!meta) {
        return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
      }
      if (meta.ownerId !== user.id && user.role !== "admin") {
        return NextResponse.json({ error: "Không có quyền thêm bộ đề vào lộ trình này." }, { status: 403 });
      }
      resolvedHubId = meta.id;
    }

    const fileEntry = formData.get("file");
    const rawTextEntry = formData.get("rawText");

    let parsed;
    if (fileEntry && typeof fileEntry !== "string" && fileEntry.size > 0) {
      const arrayBuf = await fileEntry.arrayBuffer();
      parsed = await parseUploadedQuizFile({
        buffer: Buffer.from(arrayBuf),
        fileName: fileEntry.name || "quiz.csv",
        title: titleRaw || undefined,
      });
    } else if (typeof rawTextEntry === "string" && rawTextEntry.trim().length > 0) {
      const text = rawTextEntry.trim();
      const firstChar = text[0];
      if (firstChar === "{" || firstChar === "[") {
        const jsonObj = JSON.parse(text);
        parsed = parseQuizImport(jsonObj, titleRaw || "Bộ đề nhập từ JSON");
      } else if (
        /^(?:question|cau_hoi|câu hỏi)\s*[,;]/im.test(text.split(/\r?\n/)[0] || "")
      ) {
        parsed = parseQuizCsv(text, titleRaw || "Bộ đề nhập từ CSV");
      } else {
        parsed = parseQuizStructuredText(text, titleRaw || "Bộ đề trắc nghiệm");
      }
    } else {
      return NextResponse.json(
        { error: "Vui lòng chọn file (.csv, .docx, .pdf, .txt, .md, .json) hoặc dán nội dung câu hỏi." },
        { status: 400 }
      );
    }

    const bank = await createQuizBank(user, resolvedHubId, parsed, isPublic);
    return NextResponse.json(
      { quiz: bank, questionCount: parsed.questions.length },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
