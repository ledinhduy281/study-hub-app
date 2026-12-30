import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import {
  getHubBySlugOrId,
  getHubMeta,
  mutateSchedule,
  rescheduleHub,
  toggleScheduleTask,
} from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const SchedulePatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_task"),
    taskId: z.string().min(1),
    isDone: z.boolean(),
  }),
  z.object({
    action: z.literal("add_task"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    examId: z.string().min(1),
    title: z.string().min(2).max(200),
    hours: z.number().min(0.5).max(12),
    resourceUrl: z.string().url().optional().or(z.literal("")),
  }),
]);

export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const existing = await getHubBySlugOrId(id, user.id);
    if (!existing) return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    if (existing.ownerId !== user.id && user.role !== "admin") {
      return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
    }
    const hub = await rescheduleHub(existing.id, user.id);
    return NextResponse.json({ hub });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const existing = await getHubMeta(id);
    if (!existing) return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    if (existing.ownerId !== user.id && user.role !== "admin") {
      return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
    }
    const body = SchedulePatchSchema.parse(await request.json());
    if (body.action === "toggle_task") {
      const result = await toggleScheduleTask(existing.id, body.taskId, body.isDone);
      return NextResponse.json({ ok: true, ...result });
    }
    const hub = await mutateSchedule(
      existing.id,
      { ...body, resourceUrl: body.resourceUrl || undefined },
      user.id
    );
    return NextResponse.json({ hub });
  } catch (err) {
    return handleApiError(err);
  }
}
