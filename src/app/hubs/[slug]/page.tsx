import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getHubBySlugOrId } from "@/lib/data/repository";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { HubWorkspace } from "@/components/HubWorkspace";

export default async function HubDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [viewer, lang] = await Promise.all([getCurrentUser(), getServerLang()]);
  const hub = await getHubBySlugOrId(slug, viewer?.id || null);

  if (!hub) notFound();

  const canEdit = Boolean(viewer && (viewer.id === hub.ownerId || viewer.role === "admin"));
  if (!hub.isPublic && !canEdit) {
    const h = MESSAGES[lang].hub;
    return (
      <div className="surface-card p-8 text-center flex flex-col items-center gap-3 max-w-lg mx-auto">
        <h1 className="text-xl font-bold">{h.privateTitle}</h1>
        <p className="text-sm text-[var(--muted)]">{h.privateDesc}</p>
        <Link href="/dashboard" className="btn-primary rounded-xl px-5 py-2 text-sm font-semibold">
          {h.backToPlans}
        </Link>
      </div>
    );
  }

  return <HubWorkspace initialHub={hub} canEdit={canEdit} isLoggedIn={Boolean(viewer)} />;
}
