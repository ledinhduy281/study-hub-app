import { cache } from "react";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfileByEmail, getProfileById } from "@/lib/data/repository";
import type { Profile } from "@/types/domain";

export const LOCAL_AUTH_COOKIE = "sh_local_user";
export const DEFAULT_LOCAL_EMAIL = "duy@studyhub.local";

export const getCurrentUser = cache(async (): Promise<Profile | null> => {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      return await getProfileById(user.id);
    } catch {
      return null;
    }
  }

  // Local Preview mode
  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(LOCAL_AUTH_COOKIE)?.value;
  if (cookieVal === "__logged_out__") return null;
  const email = cookieVal || DEFAULT_LOCAL_EMAIL;
  return await getProfileByEmail(email);
});

export class AuthError extends Error {
  status: 401 | 403;
  constructor(message: string, status: 401 | 403) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Bạn cần đăng nhập để thực hiện thao tác này.", 401);
  }
  if (user.status !== "active") {
    throw new AuthError("Tài khoản của bạn đang bị tạm khóa.", 403);
  }
  return user;
}

export async function requireAdmin(): Promise<Profile> {
  const user = await requireUser();
  if (user.role !== "admin") {
    throw new AuthError("Bạn không có quyền quản trị viên (403).", 403);
  }
  return user;
}
