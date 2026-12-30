"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/domain";

interface LoginPanelProps {
  currentUser: Profile | null;
  isLocalPreview: boolean;
}

export function LoginPanel({ currentUser, isLocalPreview }: LoginPanelProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleLocalSwitch(targetEmail: string | "logout") {
    setLoading(true);
    setError(null);
    try {
      const payload = targetEmail === "logout" ? { action: "logout" } : { email: targetEmail };
      const res = await fetch("/api/auth/local", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể đổi tài khoản.");
      router.push(targetEmail === "logout" ? "/" : "/dashboard");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Đã có lỗi xảy ra.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSupabaseSignOut() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng xuất thất bại.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSupabaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocalPreview) {
      setError("Chế độ Local Preview đang bật. Hãy chọn nhanh tài khoản demo bên dưới hoặc điền NEXT_PUBLIC_SUPABASE_URL trong .env.local.");
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=/dashboard`;
      if (mode === "signin") {
        const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
        if (authErr) throw authErr;
        router.push("/dashboard");
        router.refresh();
      } else {
        const { data, error: authErr } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callbackUrl },
        });
        if (authErr) throw authErr;
        if (data.session) {
          router.push("/dashboard");
          router.refresh();
        } else {
          setMessage("Đã gửi email xác nhận tài khoản. Vui lòng kiểm tra hộp thư để hoàn tất đăng ký.");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (isLocalPreview) {
      setError("Cần cấu hình Supabase OAuth credentials để dùng đăng nhập Google.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể mở đăng nhập Google.");
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto flex flex-col gap-5 py-4">
      <div className="surface-card p-6 flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Đăng nhập Study Hub Studio</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {isLocalPreview
              ? "Đang chạy Local Preview (chưa gắn Supabase keys) — chọn tài khoản mẫu bên dưới để kiểm thử cả quyền User và Admin."
              : "Đồng bộ lộ trình ôn thi, ghi chú giáo án và điểm trắc nghiệm trên mọi thiết bị với Supabase Auth."}
          </p>
        </div>

        {currentUser && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--muted)]">Đang đăng nhập</div>
              <div className="text-sm font-bold truncate">
                {currentUser.displayName} ({currentUser.role})
              </div>
              <div className="text-xs text-[var(--muted)] truncate">{currentUser.email}</div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => (isLocalPreview ? handleLocalSwitch("logout") : handleSupabaseSignOut())}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        )}

        {isLocalPreview && (
          <div className="rounded-xl border border-[var(--border)] p-4 flex flex-col gap-3" style={{ background: "var(--accent-soft)" }}>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              Chuyển nhanh tài khoản Local Preview
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLocalSwitch("duy@studyhub.local")}
                className="btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin · Duy</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLocalSwitch("linh@studyhub.local")}
                className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                <span>User · Linh</span>
              </button>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Dùng <strong>User · Linh</strong> để kiểm tra quyền truy cập bị chặn (403) ở trang <code>/admin</code>.
            </p>
          </div>
        )}

        <form onSubmit={handleSupabaseSubmit} className="flex flex-col gap-3 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`rounded-full px-3 py-1 cursor-pointer ${mode === "signin" ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`rounded-full px-3 py-1 cursor-pointer ${mode === "signup" ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}
            >
              Tạo tài khoản
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-field"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Mật khẩu
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field"
            />
          </label>

          {error && (
            <div className="rounded-lg px-3 py-2 text-xs font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-lg px-3 py-2 text-xs font-medium" style={{ background: "var(--done-bg)", color: "var(--done-text)" }}>
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
          >
            {mode === "signin" ? "Đăng nhập bằng Email" : "Đăng ký tài khoản mới"}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="btn-secondary rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
          >
            Tiếp tục với Google
          </button>
        </form>
      </div>
    </div>
  );
}
