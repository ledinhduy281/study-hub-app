import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { listHubSummaries } from "@/lib/data/repository";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="surface-card p-8 text-center flex flex-col items-center gap-3 max-w-lg mx-auto">
        <h1 className="text-xl font-bold">Vui lòng đăng nhập</h1>
        <p className="text-sm text-[var(--muted)]">
          Bạn cần đăng nhập để quản lý Study Hub và tự động chia lịch học.
        </p>
        <Link href="/login" className="btn-primary rounded-xl px-5 py-2 text-sm font-semibold">
          Đến trang đăng nhập
        </Link>
      </div>
    );
  }

  const hubs = await listHubSummaries(user.id);
  return <DashboardClient user={user} initialHubs={hubs} />;
}
