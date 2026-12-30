import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { listHubSummaries } from "@/lib/data/repository";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const [user, lang] = await Promise.all([getCurrentUser(), getServerLang()]);
  const d = MESSAGES[lang].dashboard;

  if (!user) {
    return (
      <div className="surface-card p-8 text-center flex flex-col items-center gap-3 max-w-lg mx-auto">
        <h1 className="text-xl font-bold">{d.signInTitle}</h1>
        <p className="text-sm text-[var(--muted)]">{d.signInDesc}</p>
        <Link href="/login" className="btn-primary rounded-xl px-5 py-2 text-sm font-semibold">
          {d.goLogin}
        </Link>
      </div>
    );
  }

  const hubs = await listHubSummaries(user.id);
  return <DashboardClient user={user} initialHubs={hubs} />;
}
