"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Library, LogOut, ShieldCheck, UserCircle2 } from "lucide-react";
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
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Proactively prefetch the two primary routes for instantaneous switching
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    router.prefetch("/dashboard");
    router.prefetch("/templates");
  }, [pathname, router]);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const timer = setTimeout(() => setPendingHref(null), 4000);
    return () => clearTimeout(timer);
  }, [pendingHref]);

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

  const effectivePath = pendingHref ?? pathname;
  const activeIdx = navItems.findIndex(
    (item) => effectivePath === item.href || effectivePath.startsWith(`${item.href}/`)
  );
  const isNavigating = Boolean(
    pendingHref && pendingHref !== pathname && !pathname.startsWith(`${pendingHref}/`)
  );

  return (
    <header
      className="sticky top-0 z-40 border-b border-[var(--border)] backdrop-blur-md"
      style={{ background: "var(--topbar-bg)" }}
    >
      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
        <Link
          href="/"
          prefetch={true}
          onClick={() => {
            if (pathname !== "/") setPendingHref("/");
          }}
          className="inline-flex items-center gap-2 shrink-0 font-bold text-[15px] tracking-tight text-[var(--text)] order-1"
        >
          <img
            src="/logo.svg"
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 rounded-lg shrink-0 shadow-xs"
          />
          <span className="hidden sm:inline">Study Hub Studio</span>
          <span className="sm:hidden">StudyHub</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="order-3 sm:order-2 w-full sm:w-auto sm:min-w-[292px] grid grid-cols-2 relative rounded-full border border-[var(--border)] p-1"
          style={{ background: "var(--surface-2)" }}
        >
          {/* Smooth sliding pill indicator */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full"
            style={{
              width: "calc(50% - 4px)",
              background: "var(--surface)",
              boxShadow: "var(--shadow-sm)",
              opacity: activeIdx >= 0 ? 1 : 0,
              transform: `translateX(${activeIdx === 1 ? "100%" : "0%"})`,
              transition:
                "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
            }}
          />
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeIdx === idx;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => {
                  if (pathname !== item.href) setPendingHref(item.href);
                }}
                className="relative z-10 inline-flex items-center justify-center gap-1.5 rounded-full px-3 sm:px-4 py-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 active:scale-[0.97]"
                style={{ color: active ? "var(--text)" : "var(--muted)" }}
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

      {/* Subtle top progress shimmer during slow route transitions */}
      {isNavigating && (
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 bottom-0 h-[2px] overflow-hidden bg-transparent pointer-events-none"
        >
          <span
            className="block h-full w-1/2 nav-progress-bar"
            style={{ background: "var(--accent)" }}
          />
        </div>
      )}
    </header>
  );
}
