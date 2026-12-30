import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { LanguageProvider } from "@/components/LanguageProvider";
import { getCurrentUser } from "@/lib/auth/session";
import { getStandaloneAdminSession } from "@/lib/auth/admin-session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Study Hub Studio · Self-Serve Certification Planner",
  description:
    "Create your own exam study schedule, track syllabus progress, practice timed quizzes, and share roadmaps with friends.",
  icons: { icon: "/favicon.svg" },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [user, adminSession, lang] = await Promise.all([
    getCurrentUser(),
    getStandaloneAdminSession(),
    getServerLang(),
  ]);
  const isLocalPreview = !isSupabaseConfigured();
  const f = MESSAGES[lang].footer;

  return (
    <html lang={lang} className={jakarta.variable} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var t = localStorage.getItem("study-hub-theme");
                if (t === "light" || t === "dark") {
                  document.documentElement.dataset.theme = t;
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col">
        <LanguageProvider initialLang={lang}>
          <Navbar
            user={user}
            isLocalPreview={isLocalPreview}
            adminUsername={adminSession?.username || null}
          />
          <main className="flex-1 w-full max-w-[1140px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
            {children}
          </main>
          <footer className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 pb-10 pt-6 text-center text-xs text-[var(--muted)] border-t border-[var(--border)] mt-10">
            {f.tagline}
            {isLocalPreview ? ` · ${f.localBadge}` : ""}
          </footer>
        </LanguageProvider>
      </body>
    </html>
  );
}
