import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getAdminOverview, listProfiles, listTemplates } from "@/lib/data/repository";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { AdminDashboard } from "@/components/AdminDashboard";

export default async function AdminPage() {
  const [user, lang] = await Promise.all([getCurrentUser(), getServerLang()]);
  const a = MESSAGES[lang].admin;

  if (!user || user.role !== "admin" || user.status !== "active") {
    return (
      <div className="surface-card p-8 max-w-lg mx-auto text-center flex flex-col items-center gap-3 mt-6">
        <span
          className="inline-flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ background: "var(--danger-soft)", color: "var(--danger)" }}
        >
          <ShieldAlert className="h-6 w-6" strokeWidth={1.7} />
        </span>
        <h1 className="text-xl font-bold tracking-tight">{a.forbiddenTitle}</h1>
        <p className="text-sm text-[var(--muted)]">{a.forbiddenDesc}</p>
        <div className="flex flex-wrap gap-2 mt-2">
          <Link href="/dashboard" className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold">
            {a.backToDashboard}
          </Link>
          <Link href="/login" className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold">
            {a.switchAccount}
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
