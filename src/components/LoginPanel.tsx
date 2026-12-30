"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLang } from "@/components/LanguageProvider";
import type { Profile } from "@/types/domain";

interface LoginPanelProps {
  currentUser: Profile | null;
  isLocalPreview: boolean;
}

export function LoginPanel({ currentUser, isLocalPreview }: LoginPanelProps) {
  const router = useRouter();
  const { t } = useLang();
  const l = t.login;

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
      if (!res.ok) throw new Error(data.error || l.authFailed);
      router.push(targetEmail === "logout" ? "/" : "/dashboard");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : l.authFailed);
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
      setError(err instanceof Error ? err.message : l.authFailed);
    } finally {
      setLoading(false);
    }
  }

  function getSafeNext(): string {
    if (typeof window === "undefined") return "/dashboard";
    const raw = new URLSearchParams(window.location.search).get("next") || "/dashboard";
    return raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
  }

  async function handleGoogleLogin() {
    if (isLocalPreview) return;
    setLoading(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const nextPath = getSafeNext();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : l.authFailed);
      setLoading(false);
    }
  }

  async function handleSupabaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocalPreview) {
      setError(l.localWarn);
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const nextPath = getSafeNext();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      if (mode === "signin") {
        const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
        if (authErr) throw authErr;
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error: authErr } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: callbackUrl },
        });
        if (authErr) throw authErr;
        if (data.session) {
          router.push(nextPath);
          router.refresh();
        } else {
          setMessage(l.verifyEmail);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : l.authFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto flex flex-col gap-5 py-4">
      <div className="surface-card p-6 flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{l.title}</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {isLocalPreview ? l.subtitleLocal : l.subtitleCloud}
          </p>
        </div>

        {currentUser && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--muted)]">{l.signedInAs}</div>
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
              <span>{l.signOut}</span>
            </button>
          </div>
        )}

        {isLocalPreview && (
          <div className="rounded-xl border border-[var(--border)] p-4 flex flex-col gap-3" style={{ background: "var(--accent-soft)" }}>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
              {l.localTitle}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLocalSwitch("duy@studyhub.local")}
                className="btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{l.localAdmin}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLocalSwitch("linh@studyhub.local")}
                className="btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                <span>{l.localUser}</span>
              </button>
            </div>
            <p className="text-xs text-[var(--muted)]">{l.localNote}</p>
          </div>
        )}

        {!isLocalPreview && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="btn-secondary inline-flex items-center justify-center gap-2.5 rounded-xl py-2.5 text-sm font-semibold cursor-pointer w-full"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
              </svg>
              <span>{l.google}</span>
            </button>
            <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
              <span className="h-px flex-1 bg-[var(--border)]" />
              <span>{l.orDivider}</span>
              <span className="h-px flex-1 bg-[var(--border)]" />
            </div>
          </>
        )}

        <form onSubmit={handleSupabaseSubmit} className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`rounded-full px-3 py-1 cursor-pointer ${mode === "signin" ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}
            >
              {l.tabSignIn}
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`rounded-full px-3 py-1 cursor-pointer ${mode === "signup" ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--muted)]"}`}
            >
              {l.tabSignUp}
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            {l.email}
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
            {l.password}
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

          <button type="submit" disabled={loading} className="btn-primary rounded-xl py-2.5 text-sm font-semibold cursor-pointer">
            {mode === "signin" ? l.submitSignIn : l.submitSignUp}
          </button>
        </form>
      </div>
    </div>
  );
}
