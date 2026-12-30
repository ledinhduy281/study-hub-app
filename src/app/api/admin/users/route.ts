import { NextResponse } from "next/server";
import { z } from "zod";
import {
  callSupabaseAdminRpc,
  getAdminInternalSecret,
  requireStandaloneAdmin,
} from "@/lib/auth/admin-session";
import { adminUpdateUser, listProfiles } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Profile } from "@/types/domain";

const PatchUserSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["user", "admin"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export async function GET() {
  try {
    await requireStandaloneAdmin();
    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const snap = await callSupabaseAdminRpc<{ users: unknown }>("admin_ops_snapshot", {
        p_secret: getAdminInternalSecret(),
      });
      return NextResponse.json({ users: snap.users });
    }
    const users = await listProfiles();
    return NextResponse.json({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStandaloneAdmin();
    const body = PatchUserSchema.parse(await request.json());

    if (isSupabaseConfigured() && getAdminInternalSecret()) {
      const updated = await callSupabaseAdminRpc<Profile | null>("admin_manage_user", {
        p_secret: getAdminInternalSecret(),
        p_user_id: body.userId,
        p_role: body.role || null,
        p_status: body.status || null,
      });
      if (!updated) {
        return NextResponse.json({ error: "Không tìm thấy người dùng." }, { status: 404 });
      }
      return NextResponse.json({ user: updated });
    }

    const fakeAdmin: Profile = {
      id: "standalone-admin",
      username: "admin",
      displayName: "Admin",
      email: "admin@studyhub.studio",
      role: "admin",
      status: "active",
      bio: "",
      createdAt: new Date().toISOString(),
    };
    const updated = await adminUpdateUser(fakeAdmin, body.userId, {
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
