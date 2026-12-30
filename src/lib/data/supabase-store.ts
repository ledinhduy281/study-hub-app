import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile, StudyTemplate, TemplateStatus, UserRole, UserStatus } from "@/types/domain";
import type * as localStore from "@/lib/data/local-store";

/**
 * Supabase production repository adapter.
 * Constitution Article III: NEVER reads or writes `.local-data/db.json` when Supabase is configured.
 */
function notYetWired(name: string): never {
  throw new Error(
    `Supabase adapter method "${name}" requires full SQL table RPC binding before production write. Run supabase/migrations/0001_initial_schema.sql and complete the query mapping.`
  );
}

function mapProfile(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name || row.username),
    email: String(row.email || ""),
    role: (row.role === "admin" ? "admin" : "user") as UserRole,
    status: (row.status === "suspended" ? "suspended" : "active") as UserStatus,
    bio: String(row.bio || ""),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function getProfileById(id: string): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
  return data ? mapProfile(data as Record<string, unknown>) : null;
}

export async function getProfileByEmail(email: string): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("email", email).maybeSingle();
  return data ? mapProfile(data as Record<string, unknown>) : null;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("*").eq("username", username).maybeSingle();
  return data ? mapProfile(data as Record<string, unknown>) : null;
}

export async function listProfiles(): Promise<Array<Profile & { hubCount: number }>> {
  const client = createSupabaseAdminClient() || (await createSupabaseServerClient());
  const [{ data: profiles }, { data: hubs }] = await Promise.all([
    client.from("profiles").select("*").order("created_at", { ascending: false }),
    client.from("study_hubs").select("owner_id"),
  ]);
  const counts = new Map<string, number>();
  for (const h of hubs || []) {
    const k = String((h as Record<string, unknown>).owner_id);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return (profiles || []).map((row) => {
    const p = mapProfile(row as Record<string, unknown>);
    return { ...p, hubCount: counts.get(p.id) || 0 };
  });
}

export async function listTemplates(opts?: {
  includeAllStatuses?: boolean;
  category?: string;
  search?: string;
  status?: TemplateStatus;
}): Promise<StudyTemplate[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("templates").select("*");
  if (!opts?.includeAllStatuses) query = query.eq("status", "published");
  if (opts?.status) query = query.eq("status", opts.status);
  if (opts?.category && opts.category !== "all") query = query.eq("category", opts.category);
  const { data } = await query
    .order("is_featured", { ascending: false })
    .order("clone_count", { ascending: false });
  const q = (opts?.search || "").trim().toLowerCase();
  return (data || [])
    .map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        slug: String(row.slug),
        authorId: String(row.author_id),
        title: String(row.title),
        description: String(row.description || ""),
        category: String(row.category),
        difficulty: String(row.difficulty),
        totalHours: Number(row.total_hours || 0),
        examCount: Number(row.exam_count || 0),
        status: row.status as TemplateStatus,
        isFeatured: Boolean(row.is_featured),
        isOfficial: Boolean(row.is_official),
        cloneCount: Number(row.clone_count || 0),
        payload: row.payload as StudyTemplate["payload"],
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      };
    })
    .filter((t) => (!q ? true : `${t.title} ${t.description} ${t.category}`.toLowerCase().includes(q)));
}

export const listHubSummaries: typeof localStore.listHubSummaries = async () => notYetWired("listHubSummaries");
export const getHubBySlugOrId: typeof localStore.getHubBySlugOrId = async () => notYetWired("getHubBySlugOrId");
export const createHub: typeof localStore.createHub = async () => notYetWired("createHub");
export const updateHub: typeof localStore.updateHub = async () => notYetWired("updateHub");
export const deleteHub: typeof localStore.deleteHub = async () => notYetWired("deleteHub");
export const rescheduleHub: typeof localStore.rescheduleHub = async () => notYetWired("rescheduleHub");
export const mutateSchedule: typeof localStore.mutateSchedule = async () => notYetWired("mutateSchedule");
export const mutateCurriculum: typeof localStore.mutateCurriculum = async () => notYetWired("mutateCurriculum");
export const listQuizzes: typeof localStore.listQuizzes = async () => notYetWired("listQuizzes");
export const createQuizBank: typeof localStore.createQuizBank = async () => notYetWired("createQuizBank");
export const updateQuizProgress: typeof localStore.updateQuizProgress = async () => notYetWired("updateQuizProgress");
export const cloneTemplateToUser: typeof localStore.cloneTemplateToUser = async () => notYetWired("cloneTemplateToUser");
export const clonePublicHubToUser: typeof localStore.clonePublicHubToUser = async () => notYetWired("clonePublicHubToUser");
export const getAdminOverview: typeof localStore.getAdminOverview = async () => notYetWired("getAdminOverview");
export const adminUpdateUser: typeof localStore.adminUpdateUser = async () => notYetWired("adminUpdateUser");
export const adminCreateTemplate: typeof localStore.adminCreateTemplate = async () => notYetWired("adminCreateTemplate");
export const adminUpdateTemplate: typeof localStore.adminUpdateTemplate = async () => notYetWired("adminUpdateTemplate");
export const adminDeleteTemplate: typeof localStore.adminDeleteTemplate = async () => notYetWired("adminDeleteTemplate");
