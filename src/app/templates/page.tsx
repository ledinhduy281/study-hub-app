import { listTemplates } from "@/lib/data/repository";
import { getCurrentUser } from "@/lib/auth/session";
import { TemplatesClient } from "@/components/TemplatesClient";

export default async function TemplatesPage() {
  const [templates, user] = await Promise.all([
    listTemplates({ includeAllStatuses: false }),
    getCurrentUser(),
  ]);

  return <TemplatesClient initialTemplates={templates} isLoggedIn={Boolean(user)} />;
}
