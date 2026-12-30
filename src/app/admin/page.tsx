import type { Metadata } from "next";
import {
  callSupabaseAdminRpc,
  getAdminInternalSecret,
  getStandaloneAdminSession,
} from "@/lib/auth/admin-session";
import { getAdminOverview, listProfiles, listTemplates } from "@/lib/data/repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import { AdminStudio } from "@/components/AdminStudio";
import type { AdminOverview, Profile, StudyTemplate } from "@/types/domain";

export const metadata: Metadata = {
  title: "Study Hub Admin · GCP Analytics Studio",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getStandaloneAdminSession();
  if (!session) {
    return <AdminLoginForm />;
  }

  let overview: AdminOverview;
  let users: Array<Profile & { hubCount: number }>;
  let templates: StudyTemplate[];

  if (isSupabaseConfigured() && getAdminInternalSecret()) {
    const snap = await callSupabaseAdminRpc<{
      overview: AdminOverview;
      users: Array<Profile & { hubCount: number }>;
      templates: StudyTemplate[];
    }>("admin_ops_snapshot", {
      p_secret: getAdminInternalSecret(),
    });
    overview = snap.overview;
    users = snap.users;
    templates = snap.templates;
  } else {
    [overview, users, templates] = await Promise.all([
      getAdminOverview(),
      listProfiles(),
      listTemplates({ includeAllStatuses: true }),
    ]);
  }

  return (
    <AdminStudio
      username={session.username}
      initialOverview={overview}
      initialUsers={users}
      initialTemplates={templates}
    />
  );
}
