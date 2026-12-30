import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LOCAL_AUTH_COOKIE } from "@/lib/auth/session";
import { getProfileByEmail } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-error";

const LocalAuthSchema = z.union([
  z.object({ action: z.literal("logout") }),
  z.object({ email: z.string().email() }),
]);

export async function POST(request: Request) {
  // Constitution Article III: strictly disabled in Supabase mode
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Local preview auth is disabled when Supabase is configured." },
      { status: 403 }
    );
  }

  try {
    const body = LocalAuthSchema.parse(await request.json());

    if ("action" in body) {
      const res = NextResponse.json({ ok: true, user: null });
      res.cookies.set(LOCAL_AUTH_COOKIE, "__logged_out__", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      });
      return res;
    }

    const profile = await getProfileByEmail(body.email);
    if (!profile) {
      return NextResponse.json({ error: "Không tìm thấy tài khoản mẫu này." }, { status: 404 });
    }

    const res = NextResponse.json({ ok: true, user: profile });
    res.cookies.set(LOCAL_AUTH_COOKIE, profile.email, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
