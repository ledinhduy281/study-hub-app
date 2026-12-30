import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-error";
import { recordAppEvent } from "@/lib/telemetry";
import { recordSreMetric } from "@/lib/sre";
import {
  MAX_UPLOAD_BYTES,
  parseTextToStudySections,
  parseUploadedDocument,
  type StudyPace,
} from "@/lib/doc-parser";

const ParseJsonSchema = z.object({
  text: z.string().trim().min(1, "Vui lòng dán mục lục hoặc nội dung tài liệu.").max(200_000),
  title: z.string().max(120).optional(),
  pace: z.enum(["light", "normal", "deep"]).optional(),
});

function normalizePace(raw: FormDataEntryValue | null): StudyPace {
  if (raw === "light" || raw === "deep") return raw;
  return "normal";
}

export async function POST(request: Request) {
  try {
    await requireUser();
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Vui lòng chọn file (.pdf, .docx, .md, .txt, .csv) để tải lên." },
          { status: 400 }
        );
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File vượt quá giới hạn 4 MB. Vui lòng tách nhỏ hoặc dán mục lục trực tiếp." },
          { status: 413 }
        );
      }

      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const pace = normalizePace(form.get("pace"));
      const rawTitle = form.get("title");
      const title = typeof rawTitle === "string" ? rawTitle : undefined;

      try {
        const user = await requireUser();
        const parsed = await parseUploadedDocument({
          buffer,
          fileName: file.name,
          title,
          pace,
        });
        await Promise.all([
          recordAppEvent({
            eventName: "document_parsed",
            userId: user.id,
            path: "/dashboard",
            metadata: { sourceType: parsed.sourceType, sections: parsed.sections.length, pace },
          }),
          recordSreMetric({
            route: "/api/documents/parse",
            method: "POST",
            statusCode: 200,
            latencyMs: 0,
          }),
        ]);
        return NextResponse.json({ parsed });
      } catch (parseErr) {
        const message =
          parseErr instanceof Error ? parseErr.message : "Không thể đọc nội dung tài liệu.";
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }

    const body = ParseJsonSchema.parse(await request.json());
    try {
      const parsed = parseTextToStudySections(body.text, {
        title: body.title,
        pace: body.pace || "normal",
        sourceType: "text",
      });
      return NextResponse.json({ parsed });
    } catch (parseErr) {
      const message =
        parseErr instanceof Error ? parseErr.message : "Không thể phân tích nội dung đã dán.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  } catch (err) {
    return handleApiError(err);
  }
}
