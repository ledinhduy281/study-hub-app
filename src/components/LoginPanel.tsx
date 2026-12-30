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
          setMessage(l.verifyEmail);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : l.authFailed);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (isLocalPreview) {
      setError(l.googleWarn);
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
      setError(err instanceof Error ? err.message : l.authFailed);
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

        <form onSubmit={handleSupabaseSubmit} className="flex flex-col gap-3 pt-2 border-t border-[var(--border)]">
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

          <button type="button" disabled={loading} onClick={handleGoogleLogin} className="btn-secondary rounded-xl py-2.5 text-sm font-semibold cursor-pointer">
            {l.google}
          </button>
        </form>
      </div>
    </div>
  );
}
