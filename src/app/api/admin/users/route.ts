import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { adminUpdateUser, listProfiles } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const PatchUserSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["user", "admin"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const users = await listProfiles();
    return NextResponse.json({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin();
    const body = PatchUserSchema.parse(await request.json());

    if (body.userId === admin.id && (body.status === "suspended" || body.role === "user")) {
      return NextResponse.json(
        { error: "Không thể tự khóa hoặc hạ quyền chính tài khoản quản trị đang đăng nhập." },
        { status: 400 }
      );
    }

    const updated = await adminUpdateUser(admin, body.userId, {
      role: body.role,
      status: body.status,
    });
    if (!updated) {
      return NextResponse.json({ error: "Không tìm thấy người dùng." }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
