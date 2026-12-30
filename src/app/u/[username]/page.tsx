import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, MapPin, UserCircle2 } from "lucide-react";
import { getProfileByUsername, listHubSummaries } from "@/lib/data/repository";
import { getCurrentUser } from "@/lib/auth/session";
import { getServerLang } from "@/lib/i18n/server";
import { MESSAGES } from "@/lib/i18n/messages";
import { CloneHubButton } from "@/components/CloneHubButton";

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const [profile, lang] = await Promise.all([getProfileByUsername(username), getServerLang()]);
  if (!profile) notFound();

  const [publicHubs, viewer] = await Promise.all([
    listHubSummaries(profile.id, true),
    getCurrentUser(),
  ]);
  const p = MESSAGES[lang].profile;

  return (
    <div className="flex flex-col gap-6">
      <section className="surface-card p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        <span
          className="inline-flex h-14 w-14 items-center justify-center rounded-2xl shrink-0"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <UserCircle2 className="h-8 w-8" strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{profile.displayName}</h1>
          <div className="text-sm font-semibold text-[var(--accent)]">@{profile.username}</div>
          {profile.bio && <p className="text-sm text-[var(--muted)] mt-1 max-w-2xl">{profile.bio}</p>}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold tracking-tight">
          {p.publicPlans} ({publicHubs.length})
        </h2>

        {publicHubs.length === 0 ? (
          <div className="surface-card p-8 text-center text-sm text-[var(--muted)]">{p.empty}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publicHubs.map((hub) => (
              <article key={hub.id} className="surface-card p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase bg-[var(--surface-2)] text-[var(--muted)]">
                    {hub.category}
                  </span>
                  <span className="text-xs font-semibold text-[var(--muted)] tabular">
                    {hub.progressPct}% · {hub.totalHours}h
                  </span>
                </div>
                <h3 className="text-lg font-bold tracking-tight">
                  <Link
                    href={`/hubs/${hub.slug}`}
                    prefetch={true}
                    className="hover:text-[var(--accent)] transition-colors"
                  >
                    {hub.title}
                  </Link>
                </h3>
                <p className="text-[13px] text-[var(--muted)]">{hub.description}</p>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border)]">
                  {hub.examsPreview.map((ex) => (
                    <div key={ex.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: ex.color }} />
                        {ex.name}
                      </span>
                      <span className="text-[var(--muted)] tabular">
                        {ex.examDate}
                        {ex.examTime ? ` · ${ex.examTime}` : ""}
                      </span>
                      {ex.mapUrl && (
                        <a
                          href={ex.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--accent)] hover:underline pl-3.5"
                        >
                          <MapPin className="h-3 w-3" />
                          <span>{ex.locationName || p.viewMap}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center gap-2">
                  <Link
                    href={`/hubs/${hub.slug}`}
                    prefetch={true}
                    className="btn-primary rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    {p.viewDetails}
                  </Link>
                  <CloneHubButton hubId={hub.id} isLoggedIn={Boolean(viewer)} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
