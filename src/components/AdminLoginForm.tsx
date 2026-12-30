"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck } from "lucide-react";

export function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Đăng nhập thất bại.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-10">
      <div className="surface-card p-6 sm:p-8 flex flex-col gap-5">
        <div className="flex flex-col items-center text-center gap-2">
          <span
            className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border"
            style={{
              background: "var(--accent-soft)",
              color: "var(--accent)",
              borderColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
            }}
          >
            <ShieldCheck className="h-6 w-6" strokeWidth={1.7} />
          </span>
          <h1 className="text-xl font-bold tracking-tight">Study Hub Admin Studio</h1>
          <p className="text-xs text-[var(--muted)]">
            Khu vực quản trị riêng · GCP BigQuery Warehouse &amp; Operations
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Tên đăng nhập
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-field"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--muted)]">
            Mật khẩu
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••••••"
              className="input-field"
            />
          </label>

          {error && (
            <div
              className="rounded-lg px-3 py-2 text-xs font-medium"
              style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? "Đang xác thực..." : "Đăng nhập Admin"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
