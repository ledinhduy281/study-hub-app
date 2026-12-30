import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getAdminOverview, listProfiles, listTemplates } from "@/lib/data/repository";
import { AdminDashboard } from "@/components/AdminDashboard";

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "admin" || user.status !== "active") {
    return (
      <div className="surface-card p-8 max-w-lg mx-auto text-center flex flex-col items-center gap-3 mt-6">
        <span
          className="inline-flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
        >
          <ShieldAlert className="h-6 w-6" strokeWidth={1.7} />
        </span>
        <h1 className="text-xl font-bold tracking-tight">403 · Không có quyền truy cập</h1>
        <p className="text-sm text-[var(--muted)]">
          Trang quản trị chỉ dành cho tài khoản có vai trò <strong>admin</strong> đang hoạt động.
          {user ? ` Bạn đang đăng nhập với tài khoản "${user.email}" (vai trò: ${user.role}).` : " Bạn chưa đăng nhập."}
        </p>
        <div className="flex flex-wrap gap-2 mt-2">
          <Link href="/dashboard" className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold">
            Về Dashboard
          </Link>
          <Link href="/login" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
            Đổi tài khoản
          </Link>
        </div>
      </div>
    );
  }

  const [overview, users, templates] = await Promise.all([
    getAdminOverview(),
    listProfiles(),
    listTemplates({ includeAllStatuses: true }),
  ]);

  return (
    <AdminDashboard
      currentAdmin={user}
      initialOverview={overview}
      initialUsers={users}
      initialTemplates={templates}
    />
  );
}
