import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getHubMeta, mutateCurriculum, toggleCurriculumLesson } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const CurriculumPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_lesson"),
    domainId: z.string().min(1),
    lessonId: z.string().min(1),
    done: z.boolean(),
  }),
  z.object({
    action: z.literal("save_note"),
    domainId: z.string().min(1),
    note: z.string().max(12000),
  }),
  z.object({
    action: z.literal("add_domain"),
    examId: z.string().min(1),
    title: z.string().min(2).max(160),
    resourceUrl: z.string().url().optional().or(z.literal("")),
    labDescription: z.string().max(500).optional(),
    lessons: z.array(z.string().min(1)).min(1),
  }),
]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const existing = await getHubMeta(id);
    if (!existing) return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    if (existing.ownerId !== user.id && user.role !== "admin") {
      return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
    }
    const body = CurriculumPatchSchema.parse(await request.json());
    if (body.action === "toggle_lesson") {
      const result = await toggleCurriculumLesson(
        existing.id,
        body.domainId,
        body.lessonId,
        body.done
      );
      return NextResponse.json({ ok: true, ...result });
    }
    const hub = await mutateCurriculum(
      existing.id,
      body.action === "add_domain" ? { ...body, resourceUrl: body.resourceUrl || undefined } : body,
      user.id
    );
    return NextResponse.json({ hub });
  } catch (err) {
    return handleApiError(err);
  }
}
