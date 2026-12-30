import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Study Hub Studio · Self-Serve Certification Planner",
  description:
    "Nền tảng lên lịch tự ôn thi chứng chỉ cho mọi người: Auto-scheduler, giáo án, trắc nghiệm tính giờ, chia sẻ lộ trình công khai và trang Admin.",
  icons: { icon: "/favicon.svg" },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const isLocalPreview = !isSupabaseConfigured();

  return (
    <html lang="vi" className={jakarta.variable} suppressHydrationWarning>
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
        <Navbar user={user} isLocalPreview={isLocalPreview} />
        <main className="flex-1 w-full max-w-[1140px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
        <footer className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 pb-10 pt-6 text-center text-xs text-[var(--muted)] border-t border-[var(--border)] mt-10">
          Study Hub Studio · Spec-Driven Development · Next.js + Supabase + Vercel
          {isLocalPreview ? " · Đang chạy chế độ Local Preview (.local-data/db.json)" : ""}
        </footer>
      </body>
    </html>
  );
}
