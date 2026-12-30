import crypto from "node:crypto";
import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AuthError } from "@/lib/auth/session";

export const ADMIN_SESSION_COOKIE = "sh_admin_session";
const SESSION_TTL_SEC = 60 * 60 * 12; // 12 hours

function getJwtSecret(): string {
  const s = process.env.ADMIN_JWT_SECRET;
  if (s && s.length >= 16) return s;
  // Deterministic fallback strictly for local dev preview when env is unset
  return "dev-local-only-admin-jwt-secret-change-in-prod";
}

export function getAdminInternalSecret(): string {
  return process.env.ADMIN_INTERNAL_SECRET || "";
}

export function getGcpAdminBackendUrl(): string {
  return (process.env.GCP_ADMIN_BACKEND_URL || "").replace(/\/+$/, "");
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createAdminSessionToken(username: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = JSON.stringify({ u: username, exp });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): { username: string; exp: number } | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      u?: string;
      exp?: number;
    };
    if (!parsed.u || !parsed.exp) return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return { username: parsed.u, exp: parsed.exp };
  } catch {
    return null;
  }
}

export async function getStandaloneAdminSession(): Promise<{ username: string; exp: number } | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(raw);
}

export async function requireStandaloneAdmin(): Promise<{ username: string; exp: number }> {
  const session = await getStandaloneAdminSession();
  if (!session) {
    throw new AuthError("Vui lòng đăng nhập Admin để tiếp tục (401).", 401);
  }
  return session;
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: SESSION_TTL_SEC,
  };
}

export async function callSupabaseAdminRpc<T = unknown>(
  fnName: string,
  params: Record<string, unknown>
): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/+$/, "")}/rest/v1/rpc/${fnName}`;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function verifyAdminCredentials(username: string, password: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    try {
      const ok = await callSupabaseAdminRpc<boolean>("admin_verify_login", {
        p_username: username,
        p_password: password,
      });
      return Boolean(ok);
    } catch {
      return false;
    }
  }
  const envUser = process.env.ADMIN_USERNAME || "admin";
  const envPw = process.env.ADMIN_PASSWORD || "admin-local-preview";
  return username === envUser && password === envPw;
}

export async function fetchGcpBackend<T = unknown>(
  path: string,
  options?: { method?: "GET" | "POST"; body?: unknown }
): Promise<{ status: number; data: T }> {
  const baseUrl = getGcpAdminBackendUrl();
  const secret = getAdminInternalSecret();
  if (!baseUrl || !secret) {
    throw new Error("GCP_ADMIN_BACKEND_URL or ADMIN_INTERNAL_SECRET is not configured.");
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options?.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Internal-Secret": secret,
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}
