import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_SESSION_COOKIE,
  adminCookieOptions,
  createAdminSessionToken,
  verifyAdminCredentials,
} from "@/lib/auth/admin-session";

const LoginSchema = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  try {
    const body = LoginSchema.parse(await request.json());
    const ok = await verifyAdminCredentials(body.username.trim(), body.password);
    if (!ok) {
      return NextResponse.json(
        { error: "Sai tên đăng nhập hoặc mật khẩu Admin." },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken(body.username.trim());
    const res = NextResponse.json({ ok: true, username: body.username.trim() });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, adminCookieOptions());
    return res;
  } catch {
    return NextResponse.json(
      { error: "Thông tin đăng nhập không hợp lệ." },
      { status: 400 }
    );
  }
}
