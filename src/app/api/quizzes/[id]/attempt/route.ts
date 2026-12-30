import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { updateQuizProgress } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const AttemptSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("answer"),
    questionId: z.string().min(1),
    selected: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    action: z.literal("clear_answer"),
    questionId: z.string().min(1),
  }),
  z.object({
    action: z.literal("bookmark"),
    questionId: z.string().min(1),
    bookmarked: z.boolean(),
  }),
  z.object({
    action: z.literal("reset"),
  }),
  z.object({
    action: z.literal("exam_submit"),
    answers: z.record(z.string(), z.array(z.string())),
    durationSec: z.number().min(0),
    questionIds: z.array(z.string()).optional(),
  }),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const body = AttemptSchema.parse(await request.json());
    const progress = await updateQuizProgress(id, user.id, body);
    if (!progress) {
      return NextResponse.json({ error: "Không tìm thấy bộ đề." }, { status: 404 });
    }
    return NextResponse.json({ progress });
  } catch (err) {
    return handleApiError(err);
  }
}
