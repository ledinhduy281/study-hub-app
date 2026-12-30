import { NextResponse } from "next/server";
import { z } from "zod";
import {
  callSupabaseAdminRpc,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import {
  adminCreateTemplate,
  adminDeleteTemplate,
  adminUpdateTemplate,
  listTemplates,
} from "@/lib/data/repository";
import { slugify } from "@/lib/scheduler";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/types/domain";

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

const STANDALONE_ADMIN: Profile = {
  id: "standalone-admin",
  username: "admin",
  displayName: "Study Hub Admin",
  email: "admin@studyhub.studio",
  role: "admin",
  status: "active",
  bio: "",
  createdAt: new Date().toISOString(),
};

export async function GET() {
  try {
    await requireStandaloneAdmin();
    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const snap = await callSupabaseAdminRpc<{ templates: unknown }>("admin_ops_snapshot", {
        p_secret: getAdminInternalSecret(),
      });
      return NextResponse.json({ templates: snap.templates });
    }
    const templates = await listTemplates({ includeAllStatuses: true });
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStandaloneAdmin();
    const body = CreateTemplateSchema.parse(await request.json());
    const payload = {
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
    };

    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const tpl = await callSupabaseAdminRpc("admin_manage_template", {
        p_secret: getAdminInternalSecret(),
        p_action: "create",
        p_template_id: null,
        p_payload: {
          slug: `${slugify(body.title)}-${Math.random().toString(36).slice(2, 6)}`,
          title: body.title,
          description: body.description,
          category: body.category,
          difficulty: body.difficulty,
          totalHours: body.estHours,
          examCount: 1,
          status: "published",
          isFeatured: Boolean(body.isFeatured),
          payload,
        },
      });
      return NextResponse.json({ template: tpl }, { status: 201 });
    }

    const tpl = await adminCreateTemplate(STANDALONE_ADMIN, {
      title: body.title,
      description: body.description,
      category: body.category,
      difficulty: body.difficulty,
      isFeatured: body.isFeatured,
      payload: { ...payload, exams: payload.exams.map((e) => ({ ...e, mode: "online" as const })) },
    });
    return NextResponse.json({ template: tpl }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStandaloneAdmin();
    const body = PatchTemplateSchema.parse(await request.json());

    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const tpl = await callSupabaseAdminRpc("admin_manage_template", {
        p_secret: getAdminInternalSecret(),
        p_action: "update",
        p_template_id: body.templateId,
        p_payload: {
          status: body.status,
          isFeatured: body.isFeatured,
          title: body.title,
          description: body.description,
        },
      });
      if (!tpl) {
        return NextResponse.json({ error: "Không tìm thấy template." }, { status: 404 });
      }
      return NextResponse.json({ template: tpl });
    }

    const tpl = await adminUpdateTemplate(STANDALONE_ADMIN, body.templateId, {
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
    await requireStandaloneAdmin();
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu tham số id." }, { status: 400 });
    }
    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const res = await callSupabaseAdminRpc("admin_manage_template", {
        p_secret: getAdminInternalSecret(),
        p_action: "delete",
        p_template_id: id,
        p_payload: {},
      });
      if (!res) {
        return NextResponse.json({ error: "Không tìm thấy template." }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }
    const ok = await adminDeleteTemplate(STANDALONE_ADMIN, id);
    if (!ok) {
      return NextResponse.json({ error: "Không tìm thấy template." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
