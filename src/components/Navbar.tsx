"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, LayoutDashboard, Library, LogOut, ShieldCheck, UserCircle2 } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageToggle, useLang } from "@/components/LanguageProvider";
import type { Profile } from "@/types/domain";

interface NavbarProps {
  user: Profile | null;
  isLocalPreview: boolean;
  adminUsername?: string | null;
}

export function Navbar({ user, isLocalPreview, adminUsername }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, t } = useLang();

  if (pathname.startsWith("/admin")) {
    async function handleAdminLogout() {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      router.refresh();
    }

    return (
      <header
        className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-md"
        style={{ background: "var(--topbar-bg)" }}
      >
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 shrink-0 font-bold text-[15px] tracking-tight text-[var(--text)]"
          >
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
              style={{
                background: "var(--accent-soft)",
                color: "var(--accent)",
                borderColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
              }}
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.8} />
            </span>
            <span>Study Hub Admin</span>
            <span
              className="hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide"
              style={{ background: "var(--surface-2)", color: "var(--muted)" }}
            >
              Private · GCP
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            {adminUsername && (
              <>
                <span className="hidden sm:inline-flex items-center gap-1.5 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.8} />
                  <span>@{adminUsername}</span>
                </span>
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  className="btn-secondary inline-flex items-center gap-1.5 h-9 rounded-xl px-2.5 sm:px-3 text-xs font-semibold text-[var(--text)] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span className="hidden sm:inline">{lang === "en" ? "Sign out" : "Đăng xuất"}</span>
                </button>
              </>
            )}
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  const navItems = [
    { href: "/dashboard", label: t.nav.myPlans, icon: LayoutDashboard },
    { href: "/templates", label: t.nav.templates, icon: Library },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-md"
      style={{ background: "var(--topbar-bg)" }}
    >
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="inline-flex items-center gap-2 shrink-0 font-bold text-[15px] tracking-tight text-[var(--text)] order-1">
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
            style={{
              background: "var(--accent-soft)",
              color: "var(--accent)",
              borderColor: "color-mix(in srgb, var(--accent) 25%, transparent)",
            }}
          >
            <BookOpen className="h-4 w-4" strokeWidth={1.8} />
          </span>
          <span className="hidden sm:inline">Study Hub Studio</span>
          <span className="sm:hidden">StudyHub</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="order-3 sm:order-2 w-full sm:w-auto flex sm:inline-flex items-center justify-between sm:justify-start gap-0.5 rounded-full border border-[var(--border)] p-1"
          style={{ background: "var(--surface-2)" }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors"
                style={
                  active
                    ? {
                        background: "var(--surface)",
                        color: "var(--text)",
                        boxShadow: "var(--shadow-sm)",
                      }
                    : { color: "var(--muted)" }
                }
              >
                <Icon className="h-3.5 w-3.5 hidden sm:inline" strokeWidth={1.7} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="order-2 sm:order-3 flex items-center gap-1.5 shrink-0">
          {user ? (
            <Link
              href="/login"
              title={`${user.displayName} (${user.role})${isLocalPreview ? " · Local" : ""}`}
              className="btn-secondary inline-flex items-center gap-1.5 h-9 rounded-xl px-2.5 sm:px-3 text-xs font-semibold text-[var(--text)]"
            >
              <UserCircle2 className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.7} />
              <span className="hidden md:inline max-w-[110px] truncate">{user.displayName}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="btn-primary inline-flex items-center h-9 rounded-xl px-3 text-xs font-semibold whitespace-nowrap"
            >
              {t.nav.signIn}
            </Link>
          )}
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
