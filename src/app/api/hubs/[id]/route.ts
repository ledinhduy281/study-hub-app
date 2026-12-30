import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { deleteHub, getHubBySlugOrId, updateHub } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const PatchHubSchema = z.object({
  title: z.string().min(2).max(120).optional(),
  description: z.string().max(600).optional(),
  isPublic: z.boolean().optional(),
  weekdayHours: z.number().min(0.5).max(12).optional(),
  weekendHours: z.number().min(0.5).max(16).optional(),
  restRanges: z
    .array(
      z.object({
        start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        label: z.string().min(1).max(120),
      })
    )
    .optional(),
  examUpdate: z
    .object({
      examId: z.string().min(1),
      result: z.enum(["pass", "fail"]).nullable().optional(),
      examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      examTime: z.string().max(60).nullable().optional(),
      locationName: z.string().max(180).nullable().optional(),
      mapUrl: z.string().url().nullable().optional(),
      estHours: z.number().min(1).max(400).optional(),
    })
    .optional(),
  newExam: z
    .object({
      code: z.string().min(1).max(8),
      name: z.string().min(2).max(120),
      tag: z.string().min(1).max(16),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      examTime: z.string().max(60).optional(),
      locationName: z.string().max(180).optional(),
      mapUrl: z.string().url().optional().or(z.literal("")),
      mode: z.enum(["online", "center"]).optional(),
      estHours: z.number().min(1).max(400),
    })
    .optional(),
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const viewer = await getCurrentUser();
    const hub = await getHubBySlugOrId(id, viewer?.id || null);
    if (!hub) {
      return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    }
    if (!hub.isPublic && (!viewer || (viewer.id !== hub.ownerId && viewer.role !== "admin"))) {
      return NextResponse.json({ error: "Hub này đang ở chế độ riêng tư." }, { status: 403 });
    }
    return NextResponse.json({ hub });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const existing = await getHubBySlugOrId(id, user.id);
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    }
    if (existing.ownerId !== user.id && user.role !== "admin") {
      return NextResponse.json({ error: "Bạn không có quyền chỉnh sửa Hub này." }, { status: 403 });
    }

    const body = PatchHubSchema.parse(await request.json());
    const updated = await updateHub(
      existing.id,
      {
        ...body,
        newExam: body.newExam ? { ...body.newExam, mapUrl: body.newExam.mapUrl || undefined } : undefined,
      },
      user.id
    );
    return NextResponse.json({ hub: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const existing = await getHubBySlugOrId(id, user.id);
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy Study Hub." }, { status: 404 });
    }
    if (existing.ownerId !== user.id && user.role !== "admin") {
      return NextResponse.json({ error: "Bạn không có quyền xóa Hub này." }, { status: 403 });
    }
    await deleteHub(existing.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
