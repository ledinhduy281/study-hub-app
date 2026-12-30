import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import {
  adminCreateTemplate,
  adminDeleteTemplate,
  adminUpdateTemplate,
  listTemplates,
} from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const CreateTemplateSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(600).default(""),
  category: z.string().min(1).max(40),
  difficulty: z.string().min(1).max(40).default("Intermediate"),
  isFeatured: z.boolean().optional(),
  weekdayHours: z.number().min(0.5).max(12).default(2),
  weekendHours: z.number().min(0.5).max(16).default(4),
  examName: z.string().min(2).max(120),
  examTag: z.string().min(1).max(16),
  estHours: z.number().min(1).max(300).default(24),
  offsetDays: z.number().min(7).max(365).default(30),
});

const PatchTemplateSchema = z.object({
  templateId: z.string().min(1),
  status: z.enum(["draft", "pending", "published", "archived"]).optional(),
  isFeatured: z.boolean().optional(),
  title: z.string().min(3).max(160).optional(),
  description: z.string().max(600).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const templates = await listTemplates({ includeAllStatuses: true });
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = CreateTemplateSchema.parse(await request.json());
    const tpl = await adminCreateTemplate(admin, {
      title: body.title,
      description: body.description,
      category: body.category,
      difficulty: body.difficulty,
      isFeatured: body.isFeatured,
      payload: {
        weekdayHours: body.weekdayHours,
        weekendHours: body.weekendHours,
        exams: [
          {
            code: body.examTag.slice(0, 6).toUpperCase(),
            name: body.examName,
            tag: body.examTag.toUpperCase(),
            color: "#0F766E",
            offsetDays: body.offsetDays,
            mode: "online",
            estHours: body.estHours,
          },
        ],
      },
    });
    return NextResponse.json({ template: tpl }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = PatchTemplateSchema.parse(await request.json());
    const tpl = await adminUpdateTemplate(admin, body.templateId, {
      status: body.status,
      isFeatured: body.isFeatured,
      title: body.title,
      description: body.description,
    });
    if (!tpl) {
      return NextResponse.json({ error: "Không tìm thấy template." }, { status: 404 });
    }
    return NextResponse.json({ template: tpl });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdmin();
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu tham số id." }, { status: 400 });
    }
    const ok = await adminDeleteTemplate(admin, id);
    if (!ok) {
      return NextResponse.json({ error: "Không tìm thấy template." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
