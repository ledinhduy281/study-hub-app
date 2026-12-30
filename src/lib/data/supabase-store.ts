import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import dp700Raw from "@/lib/data/dp700-bank.json";
import { gradeExamSubmission, parseQuizImport, type ParsedQuizImport } from "@/lib/quiz-engine";
import { addDaysISO, generateSchedule, slugify } from "@/lib/scheduler";
import type { CreateHubInput } from "@/lib/data/local-store";
import type {
  AdminOverview,
  AuditLog,
  CurriculumDomain,
  CurriculumLesson,
  Exam,
  ExamAttemptSummary,
  Profile,
  QuizBank,
  QuizProgress,
  ResourceLink,
  RestRange,
  ScheduleDay,
  ScheduleTask,
  StudyHub,
  StudyHubDetail,
  StudyTemplate,
  TemplatePayload,
  TemplateStatus,
  UserRole,
  UserStatus,
} from "@/types/domain";

function mapProfile(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name || row.username),
    email: String(row.email || ""),
    role: row.role === "admin" ? "admin" : "user",
    status: row.status === "suspended" ? "suspended" : "active",
    bio: String(row.bio || ""),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapHub(row: Record<string, unknown>): StudyHub {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    slug: String(row.slug),
    title: String(row.title),
    description: String(row.description || ""),
    category: String(row.category || "data-ai"),
    startDate: String(row.start_date),
    weekdayHours: Number(row.weekday_hours || 3),
    weekendHours: Number(row.weekend_hours || 5),
    restRanges: (Array.isArray(row.rest_ranges) ? row.rest_ranges : []) as RestRange[],
    isPublic: Boolean(row.is_public),
    clonedFromTemplateId: row.cloned_from_template_id ? String(row.cloned_from_template_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapExam(row: Record<string, unknown>): Exam {
  return {
    id: String(row.id),
    hubId: String(row.hub_id),
    code: String(row.code),
    name: String(row.name),
    tag: String(row.tag),
    color: String(row.color || "#0F766E"),
    examDate: String(row.exam_date),
    examTime: row.exam_time ? String(row.exam_time) : null,
    locationName: row.location_name ? String(row.location_name) : null,
    mapUrl: row.map_url ? String(row.map_url) : null,
    mode: row.mode === "center" ? "center" : "online",
    estHours: Number(row.est_hours || 0),
    result: row.result === "pass" || row.result === "fail" ? row.result : null,
    links: (Array.isArray(row.links) ? row.links : []) as ResourceLink[],
    isPast: Boolean(row.is_past),
    position: Number(row.position || 0),
  };
}

function mapTask(row: Record<string, unknown>): ScheduleTask {
  return {
    id: String(row.id),
    dayId: String(row.day_id),
    hubId: String(row.hub_id),
    examId: String(row.exam_id),
    title: String(row.title),
    hours: Number(row.hours || 0),
    resourceUrl: row.resource_url ? String(row.resource_url) : null,
    tip: row.tip ? String(row.tip) : null,
    isDone: Boolean(row.is_done),
    position: Number(row.position || 0),
  };
}

function mapDomain(row: Record<string, unknown>): CurriculumDomain {
  return {
    id: String(row.id),
    hubId: String(row.hub_id),
    examId: String(row.exam_id),
    title: String(row.title),
    resourceUrl: row.resource_url ? String(row.resource_url) : null,
    resourceLabel: row.resource_label ? String(row.resource_label) : null,
    labDescription: row.lab_description ? String(row.lab_description) : null,
    lessons: (Array.isArray(row.lessons) ? row.lessons : []) as CurriculumLesson[],
    note: String(row.note || ""),
    position: Number(row.position || 0),
  };
}

function mapQuizBank(row: Record<string, unknown>): QuizBank {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    hubId: row.hub_id ? String(row.hub_id) : null,
    title: String(row.title),
    description: String(row.description || ""),
    sourceUrl: row.source_url ? String(row.source_url) : null,
    passThreshold: Number(row.pass_threshold || 70),
    caseStudies: (row.case_studies || {}) as QuizBank["caseStudies"],
    questions: (Array.isArray(row.questions) ? row.questions : []) as QuizBank["questions"],
    isPublic: Boolean(row.is_public),
    createdAt: String(row.created_at),
  };
}

function mapQuizProgress(row: Record<string, unknown>): QuizProgress {
  return {
    quizId: String(row.quiz_id),
    userId: String(row.user_id),
    answers: (row.answers || {}) as Record<string, string[]>,
    wrongIds: (Array.isArray(row.wrong_ids) ? row.wrong_ids : []) as string[],
    bookmarks: (Array.isArray(row.bookmarks) ? row.bookmarks : []) as string[],
    examAttempts: (Array.isArray(row.exam_attempts) ? row.exam_attempts : []) as ExamAttemptSummary[],
    updatedAt: String(row.updated_at),
  };
}

function mapTemplate(row: Record<string, unknown>): StudyTemplate {
  return {
    id: String(row.id),
    slug: String(row.slug),
    authorId: row.author_id ? String(row.author_id) : "",
    authorName: String(row.author_name || "Study Hub Team"),
    title: String(row.title),
    description: String(row.description || ""),
    category: String(row.category || "data-ai"),
    difficulty: String(row.difficulty || "Intermediate"),
    totalHours: Number(row.total_hours || 0),
    examCount: Number(row.exam_count || 0),
    status: row.status as TemplateStatus,
    isFeatured: Boolean(row.is_featured),
    isOfficial: Boolean(row.is_official),
    cloneCount: Number(row.clone_count || 0),
    payload: (row.payload || { weekdayHours: 2, weekendHours: 4, exams: [] }) as TemplatePayload,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAudit(row: Record<string, unknown>): AuditLog {
  return {
    id: String(row.id),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorEmail: String(row.actor_email || ""),
    action: String(row.action),
    targetType: String(row.target_type),
    targetId: String(row.target_id),
    metadata: (row.metadata || {}) as Record<string, unknown>,
    createdAt: String(row.created_at),
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function writeAudit(
  actor: Profile,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
) {
  const supabase = await createSupabaseServerClient();
  await supabase.from("audit_logs").insert({
    actor_id: actor.id,
    actor_email: actor.email,
    action,
    target_type: targetType,
    target_id: targetId,
    metadata,
  });
}

async function resolveHubRow(slugOrId: string) {
  const supabase = await createSupabaseServerClient();
  const col = UUID_RE.test(slugOrId) ? "id" : "slug";
  const { data } = await supabase.from("study_hubs").select("*").eq(col, slugOrId).maybeSingle();
  return data as Record<string, unknown> | null;
}

export async function getHubMeta(
  slugOrId: string
): Promise<{ id: string; ownerId: string } | null> {
  const supabase = await createSupabaseServerClient();
  const col = UUID_RE.test(slugOrId) ? "id" : "slug";
  const { data } = await supabase
    .from("study_hubs")
    .select("id, owner_id")
    .eq(col, slugOrId)
    .maybeSingle();
  if (!data) return null;
  return { id: String(data.id), ownerId: String(data.owner_id) };
}

export async function toggleScheduleTask(
  hubId: string,
  taskId: string,
  isDone: boolean
): Promise<{ taskId: string; isDone: boolean }> {
  const supabase = await createSupabaseServerClient();
  const [taskRes, hubRes] = await Promise.all([
    supabase
      .from("schedule_tasks")
      .update({ is_done: isDone })
      .eq("id", taskId)
      .eq("hub_id", hubId)
      .select("id")
      .maybeSingle(),
    supabase
      .from("study_hubs")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", hubId),
  ]);
  if (taskRes.error) {
    throw new Error(taskRes.error.message || "Không thể cập nhật trạng thái bài học.");
  }
  if (!taskRes.data) {
    throw new Error("Không tìm thấy bài học hoặc bạn không có quyền cập nhật.");
  }
  if (hubRes.error) {
    throw new Error(hubRes.error.message || "Không thể cập nhật thời gian lộ trình.");
  }
  return { taskId, isDone };
}

export async function toggleCurriculumLesson(
  hubId: string,
  domainId: string,
  lessonId: string,
  done: boolean
): Promise<{ domainId: string; lessonId: string; done: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data: domRow, error: fetchErr } = await supabase
    .from("curriculum_domains")
    .select("lessons")
    .eq("id", domainId)
    .eq("hub_id", hubId)
    .maybeSingle();

  if (fetchErr) {
    throw new Error(fetchErr.message || "Không thể tải nội dung chương học.");
  }
  if (!domRow) {
    throw new Error("Không tìm thấy chương học để cập nhật.");
  }

  const lessons = (Array.isArray(domRow.lessons) ? domRow.lessons : []) as CurriculumLesson[];
  if (!lessons.some((l) => l.id === lessonId)) {
    throw new Error("Không tìm thấy bài học trong chương này.");
  }

  const next = lessons.map((l) => (l.id === lessonId ? { ...l, done } : l));
  const [domRes, hubRes] = await Promise.all([
    supabase
      .from("curriculum_domains")
      .update({ lessons: next })
      .eq("id", domainId)
      .eq("hub_id", hubId)
      .select("id")
      .maybeSingle(),
    supabase
      .from("study_hubs")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", hubId),
  ]);

  if (domRes.error) {
    throw new Error(domRes.error.message || "Không thể lưu trạng thái bài học.");
  }
  if (!domRes.data) {
    throw new Error("Không có quyền cập nhật chương học này.");
  }
  if (hubRes.error) {
    throw new Error(hubRes.error.message || "Không thể cập nhật thời gian lộ trình.");
  }
  return { domainId, lessonId, done };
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

export async function listHubSummaries(ownerId?: string, publicOnly = false) {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("study_hubs").select("*").order("updated_at", { ascending: false });
  if (ownerId) query = query.eq("owner_id", ownerId);
  if (publicOnly) query = query.eq("is_public", true);
  const { data: hubRows, error } = await query;
  if (error) throw new Error(error.message);
  if (!hubRows || hubRows.length === 0) return [];

  const hubs = hubRows.map((r) => mapHub(r as Record<string, unknown>));
  const hubIds = hubs.map((h) => h.id);

  const [{ data: examRows }, { data: taskRows }, { data: quizRows }] = await Promise.all([
    supabase.from("exams").select("*").in("hub_id", hubIds).order("position", { ascending: true }),
    supabase.from("schedule_tasks").select("hub_id, hours, is_done").in("hub_id", hubIds),
    supabase.from("quiz_banks").select("hub_id").in("hub_id", hubIds),
  ]);

  return hubs.map((hub) => {
    const exams = (examRows || [])
      .filter((e) => String((e as Record<string, unknown>).hub_id) === hub.id)
      .map((e) => mapExam(e as Record<string, unknown>));
    const tasks = (taskRows || []).filter((t) => String((t as Record<string, unknown>).hub_id) === hub.id);
    const totalTasks = tasks.length;
    const doneTasks = tasks.filter((t) => Boolean((t as Record<string, unknown>).is_done)).length;
    const totalHours =
      Math.round(tasks.reduce((s, t) => s + Number((t as Record<string, unknown>).hours || 0), 0) * 10) / 10;
    const doneHours =
      Math.round(
        tasks
          .filter((t) => Boolean((t as Record<string, unknown>).is_done))
          .reduce((s, t) => s + Number((t as Record<string, unknown>).hours || 0), 0) * 10
      ) / 10;
    const quizCount = (quizRows || []).filter((q) => String((q as Record<string, unknown>).hub_id) === hub.id).length;

    return {
      ...hub,
      examCount: exams.length,
      passedExams: exams.filter((e) => e.result === "pass").length,
      totalTasks,
      doneTasks,
      totalHours,
      doneHours,
      progressPct: totalHours > 0 ? Math.round((doneHours / totalHours) * 100) : 0,
      quizCount,
      examsPreview: exams.slice(0, 4).map((e) => ({
        id: e.id,
        tag: e.tag,
        name: e.name,
        examDate: e.examDate,
        examTime: e.examTime,
        locationName: e.locationName,
        mapUrl: e.mapUrl,
        color: e.color,
        mode: e.mode,
      })),
    };
  });
}

export async function getHubBySlugOrId(
  slugOrId: string,
  viewerId?: string | null
): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const hubRow = await resolveHubRow(slugOrId);
  if (!hubRow) return null;
  const hub = mapHub(hubRow);

  const [
    { data: ownerRow },
    { data: examRows },
    { data: dayRows },
    { data: taskRows },
    { data: domainRows },
    { data: quizRows },
  ] = await Promise.all([
    supabase.from("profiles").select("id, username, display_name, bio").eq("id", hub.ownerId).maybeSingle(),
    supabase.from("exams").select("*").eq("hub_id", hub.id).order("position", { ascending: true }),
    supabase.from("schedule_days").select("*").eq("hub_id", hub.id).order("date", { ascending: true }),
    supabase.from("schedule_tasks").select("*").eq("hub_id", hub.id).order("position", { ascending: true }),
    supabase.from("curriculum_domains").select("*").eq("hub_id", hub.id).order("position", { ascending: true }),
    supabase.from("quiz_banks").select("*").eq("hub_id", hub.id).order("created_at", { ascending: true }),
  ]);

  const tasksByDay = new Map<string, ScheduleTask[]>();
  for (const r of taskRows || []) {
    const task = mapTask(r as Record<string, unknown>);
    const list = tasksByDay.get(task.dayId) || [];
    list.push(task);
    tasksByDay.set(task.dayId, list);
  }

  const days: ScheduleDay[] = (dayRows || []).map((r) => {
    const row = r as Record<string, unknown>;
    const id = String(row.id);
    return {
      id,
      hubId: hub.id,
      date: String(row.date),
      dayType: row.day_type as ScheduleDay["dayType"],
      examId: row.exam_id ? String(row.exam_id) : null,
      restLabel: row.rest_label ? String(row.rest_label) : null,
      note: row.note ? String(row.note) : null,
      tasks: tasksByDay.get(id) || [],
    };
  });

  const banks = (quizRows || []).map((r) => mapQuizBank(r as Record<string, unknown>));
  let progressByQuiz = new Map<string, QuizProgress>();
  if (viewerId && banks.length > 0) {
    const { data: progRows } = await supabase
      .from("quiz_progress")
      .select("*")
      .eq("user_id", viewerId)
      .in("quiz_id", banks.map((b) => b.id));
    for (const p of progRows || []) {
      const mapped = mapQuizProgress(p as Record<string, unknown>);
      progressByQuiz.set(mapped.quizId, mapped);
    }
  }

  const owner = ownerRow
    ? {
        id: String((ownerRow as Record<string, unknown>).id),
        username: String((ownerRow as Record<string, unknown>).username),
        displayName: String((ownerRow as Record<string, unknown>).display_name),
        bio: String((ownerRow as Record<string, unknown>).bio || ""),
      }
    : { id: hub.ownerId, username: "learner", displayName: "Learner", bio: "" };

  return {
    ...hub,
    owner,
    exams: (examRows || []).map((e) => mapExam(e as Record<string, unknown>)),
    days,
    domains: (domainRows || []).map((d) => mapDomain(d as Record<string, unknown>)),
    quizzes: banks.map((bank) => ({ bank, progress: progressByQuiz.get(bank.id) || null })),
  };
}

async function insertGeneratedDays(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  hubId: string,
  daysDraft: ReturnType<typeof generateSchedule>
) {
  if (daysDraft.length === 0) return;
  const dayInserts = daysDraft.map((d) => ({
    hub_id: hubId,
    date: d.date,
    day_type: d.dayType,
    exam_id: d.examId || null,
    rest_label: d.restLabel || null,
    note: d.note || null,
  }));
  const { data: insertedDays, error: dayErr } = await supabase
    .from("schedule_days")
    .insert(dayInserts)
    .select("id, date");
  if (dayErr) throw new Error(dayErr.message);

  const dayIdByDate = new Map<string, string>();
  for (const row of insertedDays || []) {
    dayIdByDate.set(String(row.date), String(row.id));
  }

  const taskInserts: Array<Record<string, unknown>> = [];
  for (const d of daysDraft) {
    const realDayId = dayIdByDate.get(d.date);
    if (!realDayId) continue;
    for (const t of d.tasks) {
      taskInserts.push({
        day_id: realDayId,
        hub_id: hubId,
        exam_id: t.examId,
        title: t.title,
        hours: t.hours,
        resource_url: t.resourceUrl || null,
        tip: t.tip || null,
        is_done: t.isDone,
        position: t.position,
      });
    }
  }
  if (taskInserts.length > 0) {
    const { error: taskErr } = await supabase.from("schedule_tasks").insert(taskInserts);
    if (taskErr) throw new Error(taskErr.message);
  }
}

export async function createHub(owner: Profile, input: CreateHubInput): Promise<StudyHubDetail> {
  const supabase = await createSupabaseServerClient();
  const baseSlug = slugify(input.title);
  const uniqueSuffix = Math.random().toString(36).slice(2, 6);
  const slug = `${baseSlug}-${uniqueSuffix}`;

  const { data: hubRow, error: hubErr } = await supabase
    .from("study_hubs")
    .insert({
      owner_id: owner.id,
      slug,
      title: input.title.trim(),
      description: (input.description || "").trim(),
      category: input.category || "data-ai",
      start_date: input.startDate,
      weekday_hours: input.weekdayHours,
      weekend_hours: input.weekendHours,
      rest_ranges: input.restRanges || [],
      is_public: Boolean(input.isPublic),
      cloned_from_template_id:
        input.clonedFromTemplateId && UUID_RE.test(input.clonedFromTemplateId)
          ? input.clonedFromTemplateId
          : null,
    })
    .select("*")
    .single();
  if (hubErr || !hubRow) throw new Error(hubErr?.message || "Cannot create study hub");
  const hub = mapHub(hubRow as Record<string, unknown>);

  const examInserts = input.exams.map((ex, idx) => ({
    hub_id: hub.id,
    code: ex.code.trim().toUpperCase().slice(0, 8),
    name: ex.name.trim(),
    tag: ex.tag.trim().toUpperCase().slice(0, 14),
    color: ex.color || "#0F766E",
    exam_date: ex.examDate,
    exam_time: ex.examTime || null,
    location_name: ex.locationName || null,
    map_url: ex.mapUrl || null,
    mode: ex.mode || (ex.locationName || ex.mapUrl ? "center" : "online"),
    est_hours: Number(ex.estHours) || 12,
    links: ex.links || [],
    position: idx,
  }));

  const { data: examRows, error: exErr } = await supabase.from("exams").insert(examInserts).select("*");
  if (exErr) throw new Error(exErr.message);
  const exams = (examRows || []).map((e) => mapExam(e as Record<string, unknown>));

  const domainInserts: Array<Record<string, unknown>> = [];
  input.exams.forEach((exInput, idx) => {
    const realExam = exams[idx];
    if (!realExam) return;
    if (exInput.domains && exInput.domains.length > 0) {
      exInput.domains.forEach((d, dIdx) => {
        domainInserts.push({
          hub_id: hub.id,
          exam_id: realExam.id,
          title: d.title,
          resource_url: d.resourceUrl || null,
          resource_label: d.resourceLabel || null,
          lab_description: d.labDescription || null,
          lessons: d.lessons.map((label, lIdx) => ({ id: `l${lIdx + 1}`, label, done: false })),
          note: "",
          position: dIdx,
        });
      });
    } else {
      domainInserts.push({
        hub_id: hub.id,
        exam_id: realExam.id,
        title: `${realExam.tag} · Core Concepts & Practice`,
        resource_url: realExam.links[0]?.url || null,
        resource_label: realExam.links[0]?.label || null,
        lab_description: "Thực hành lab theo blueprint chính thức và tổng hợp ghi chú sau mỗi bài.",
        lessons: [
          { id: "l1", label: "Đọc tài liệu cốt lõi & nắm rõ blueprint", done: false },
          { id: "l2", label: "Thực hành lab trọng tâm", done: false },
          { id: "l3", label: "Làm đề thi thử (Mock) & ôn lại câu sai", done: false },
        ],
        note: "",
        position: 0,
      });
    }
  });

  const { data: domRows, error: domErr } = await supabase
    .from("curriculum_domains")
    .insert(domainInserts)
    .select("*");
  if (domErr) throw new Error(domErr.message);
  const domains = (domRows || []).map((d) => mapDomain(d as Record<string, unknown>));

  const draftDays = generateSchedule({
    hubId: hub.id,
    startDate: hub.startDate,
    weekdayHours: hub.weekdayHours,
    weekendHours: hub.weekendHours,
    restRanges: hub.restRanges,
    exams,
    domains,
  });
  await insertGeneratedDays(supabase, hub.id, draftDays);

  if (input.includeDp700Quiz) {
    const parsed = parseQuizImport(dp700Raw, "DP-700 Practice Quiz (55 câu)");
    await supabase.from("quiz_banks").insert({
      owner_id: owner.id,
      hub_id: hub.id,
      title: "DP-700 Practice Quiz (55 câu)",
      description: parsed.description,
      source_url: parsed.sourceUrl,
      pass_threshold: parsed.passThreshold,
      case_studies: parsed.caseStudies,
      questions: parsed.questions,
      is_public: hub.isPublic,
    });
  }

  const full = await getHubBySlugOrId(hub.id, owner.id);
  if (!full) throw new Error("Failed to load created hub");
  return full;
}

export async function updateHub(
  hubId: string,
  patch: {
    title?: string;
    description?: string;
    isPublic?: boolean;
    weekdayHours?: number;
    weekendHours?: number;
    restRanges?: RestRange[];
    examUpdate?: {
      examId: string;
      result?: "pass" | "fail" | null;
      examDate?: string;
      examTime?: string | null;
      locationName?: string | null;
      mapUrl?: string | null;
      estHours?: number;
    };
    newExam?: CreateHubInput["exams"][number];
  },
  viewerId: string
): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const hubRow = await resolveHubRow(hubId);
  if (!hubRow) return null;
  const realId = String(hubRow.id);

  const hubPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) hubPatch.title = patch.title.trim();
  if (patch.description !== undefined) hubPatch.description = patch.description.trim();
  if (patch.isPublic !== undefined) {
    hubPatch.is_public = patch.isPublic;
    await supabase.from("quiz_banks").update({ is_public: patch.isPublic }).eq("hub_id", realId);
  }
  if (patch.weekdayHours !== undefined) hubPatch.weekday_hours = patch.weekdayHours;
  if (patch.weekendHours !== undefined) hubPatch.weekend_hours = patch.weekendHours;
  if (patch.restRanges !== undefined) hubPatch.rest_ranges = patch.restRanges;

  await supabase.from("study_hubs").update(hubPatch).eq("id", realId);

  if (patch.examUpdate) {
    const exPatch: Record<string, unknown> = {};
    if (patch.examUpdate.result !== undefined) exPatch.result = patch.examUpdate.result;
    if (patch.examUpdate.examDate !== undefined) exPatch.exam_date = patch.examUpdate.examDate;
    if (patch.examUpdate.examTime !== undefined) exPatch.exam_time = patch.examUpdate.examTime;
    if (patch.examUpdate.locationName !== undefined) exPatch.location_name = patch.examUpdate.locationName;
    if (patch.examUpdate.mapUrl !== undefined) exPatch.map_url = patch.examUpdate.mapUrl;
    if (patch.examUpdate.estHours !== undefined) exPatch.est_hours = patch.examUpdate.estHours;
    await supabase.from("exams").update(exPatch).eq("id", patch.examUpdate.examId).eq("hub_id", realId);
  }

  if (patch.newExam) {
    const { data: exExisting } = await supabase.from("exams").select("id").eq("hub_id", realId);
    const { data: createdEx } = await supabase
      .from("exams")
      .insert({
        hub_id: realId,
        code: patch.newExam.code.toUpperCase().slice(0, 8),
        name: patch.newExam.name.trim(),
        tag: patch.newExam.tag.toUpperCase().slice(0, 14),
        color: patch.newExam.color || "#0F766E",
        exam_date: patch.newExam.examDate,
        exam_time: patch.newExam.examTime || null,
        location_name: patch.newExam.locationName || null,
        map_url: patch.newExam.mapUrl || null,
        mode: patch.newExam.mode || (patch.newExam.mapUrl ? "center" : "online"),
        est_hours: Number(patch.newExam.estHours) || 12,
        links: patch.newExam.links || [],
        position: (exExisting || []).length,
      })
      .select("id, tag")
      .single();

    if (createdEx) {
      await supabase.from("curriculum_domains").insert({
        hub_id: realId,
        exam_id: createdEx.id,
        title: `${createdEx.tag} · Core Modules`,
        lab_description: "Thực hành lab theo giáo trình chính thức.",
        lessons: [
          { id: "l1", label: "Nắm chắc khái niệm nền tảng", done: false },
          { id: "l2", label: "Thực hành lab & bài tập", done: false },
          { id: "l3", label: "Thi thử & rà soát lỗi sai", done: false },
        ],
        note: "",
        position: 0,
      });
    }
  }

  return getHubBySlugOrId(realId, viewerId);
}

export async function deleteHub(hubId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const hubRow = await resolveHubRow(hubId);
  if (!hubRow) return false;
  const { error } = await supabase.from("study_hubs").delete().eq("id", String(hubRow.id));
  return !error;
}

export async function rescheduleHub(hubId: string, viewerId: string): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const existing = await getHubBySlugOrId(hubId, viewerId);
  if (!existing) return null;

  const preserveDoneTitles = new Set(
    existing.days
      .flatMap((d) => d.tasks)
      .filter((t) => t.isDone)
      .map((t) => `${t.examId}::${t.title}`)
  );

  await supabase.from("schedule_days").delete().eq("hub_id", existing.id);

  const draftDays = generateSchedule({
    hubId: existing.id,
    startDate: existing.startDate,
    weekdayHours: existing.weekdayHours,
    weekendHours: existing.weekendHours,
    restRanges: existing.restRanges,
    exams: existing.exams,
    domains: existing.domains,
    preserveDoneTitles,
  });

  await insertGeneratedDays(supabase, existing.id, draftDays);
  await supabase.from("study_hubs").update({ updated_at: new Date().toISOString() }).eq("id", existing.id);
  return getHubBySlugOrId(existing.id, viewerId);
}

export async function mutateSchedule(
  hubId: string,
  payload:
    | { action: "toggle_task"; taskId: string; isDone: boolean }
    | { action: "add_task"; date: string; examId: string; title: string; hours: number; resourceUrl?: string },
  viewerId: string
): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const hubRow = await resolveHubRow(hubId);
  if (!hubRow) return null;
  const realId = String(hubRow.id);

  if (payload.action === "toggle_task") {
    const { data, error } = await supabase
      .from("schedule_tasks")
      .update({ is_done: payload.isDone })
      .eq("id", payload.taskId)
      .eq("hub_id", realId)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Không tìm thấy công việc để cập nhật.");
  } else {
    let { data: dayRow } = await supabase
      .from("schedule_days")
      .select("id, day_type")
      .eq("hub_id", realId)
      .eq("date", payload.date)
      .maybeSingle();

    if (!dayRow) {
      const { data: created } = await supabase
        .from("schedule_days")
        .insert({ hub_id: realId, date: payload.date, day_type: "study" })
        .select("id, day_type")
        .single();
      dayRow = created;
    } else if (dayRow.day_type !== "study") {
      await supabase.from("schedule_days").update({ day_type: "study" }).eq("id", dayRow.id);
    }

    if (dayRow) {
      await supabase.from("schedule_tasks").insert({
        day_id: dayRow.id,
        hub_id: realId,
        exam_id: payload.examId,
        title: payload.title.trim(),
        hours: Math.max(0.5, payload.hours),
        resource_url: payload.resourceUrl || null,
        is_done: false,
      });
    }
  }

  await supabase.from("study_hubs").update({ updated_at: new Date().toISOString() }).eq("id", realId);
  return getHubBySlugOrId(realId, viewerId);
}

export async function mutateCurriculum(
  hubId: string,
  payload:
    | { action: "toggle_lesson"; domainId: string; lessonId: string; done: boolean }
    | { action: "save_note"; domainId: string; note: string }
    | {
        action: "add_domain";
        examId: string;
        title: string;
        resourceUrl?: string;
        labDescription?: string;
        lessons: string[];
      },
  viewerId: string
): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const hubRow = await resolveHubRow(hubId);
  if (!hubRow) return null;
  const realId = String(hubRow.id);

  if (payload.action === "toggle_lesson") {
    const { data: domRow, error: fetchErr } = await supabase
      .from("curriculum_domains")
      .select("lessons")
      .eq("id", payload.domainId)
      .eq("hub_id", realId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!domRow) throw new Error("Không tìm thấy chương học.");
    const lessons = (Array.isArray(domRow.lessons) ? domRow.lessons : []) as CurriculumLesson[];
    const next = lessons.map((l) => (l.id === payload.lessonId ? { ...l, done: payload.done } : l));
    const { error: updErr } = await supabase
      .from("curriculum_domains")
      .update({ lessons: next })
      .eq("id", payload.domainId)
      .eq("hub_id", realId);
    if (updErr) throw new Error(updErr.message);
  } else if (payload.action === "save_note") {
    const { error: noteErr } = await supabase
      .from("curriculum_domains")
      .update({ note: payload.note.slice(0, 12000) })
      .eq("id", payload.domainId)
      .eq("hub_id", realId);
    if (noteErr) throw new Error(noteErr.message);
  } else {
    await supabase.from("curriculum_domains").insert({
      hub_id: realId,
      exam_id: payload.examId,
      title: payload.title.trim(),
      resource_url: payload.resourceUrl || null,
      resource_label: payload.resourceUrl ? "Tài liệu tham khảo" : null,
      lab_description: payload.labDescription || null,
      lessons: payload.lessons
        .map((l) => l.trim())
        .filter(Boolean)
        .map((label, idx) => ({ id: `l${idx + 1}`, label, done: false })),
      note: "",
    });
  }

  return getHubBySlugOrId(realId, viewerId);
}

export async function listQuizzes(hubId?: string): Promise<QuizBank[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from("quiz_banks").select("*").order("created_at", { ascending: true });
  if (hubId) query = query.eq("hub_id", hubId);
  const { data } = await query;
  return (data || []).map((r) => mapQuizBank(r as Record<string, unknown>));
}

export async function createQuizBank(
  owner: Profile,
  hubId: string | null,
  parsed: ParsedQuizImport,
  isPublic = false
): Promise<QuizBank> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quiz_banks")
    .insert({
      owner_id: owner.id,
      hub_id: hubId,
      title: parsed.title,
      description: parsed.description,
      source_url: parsed.sourceUrl,
      pass_threshold: parsed.passThreshold,
      case_studies: parsed.caseStudies,
      questions: parsed.questions,
      is_public: isPublic,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Cannot create quiz bank");
  return mapQuizBank(data as Record<string, unknown>);
}

export async function updateQuizProgress(
  quizId: string,
  userId: string,
  payload:
    | { action: "answer"; questionId: string; selected: string[] }
    | { action: "clear_answer"; questionId: string }
    | { action: "bookmark"; questionId: string; bookmarked: boolean }
    | { action: "reset" }
    | { action: "exam_submit"; answers: Record<string, string[]>; durationSec: number; questionIds?: string[] }
): Promise<QuizProgress | null> {
  const supabase = await createSupabaseServerClient();
  const { data: bankRow } = await supabase.from("quiz_banks").select("*").eq("id", quizId).maybeSingle();
  if (!bankRow) return null;
  const bank = mapQuizBank(bankRow as Record<string, unknown>);

  const { data: existingRow } = await supabase
    .from("quiz_progress")
    .select("*")
    .eq("quiz_id", quizId)
    .eq("user_id", userId)
    .maybeSingle();

  const progress: QuizProgress = existingRow
    ? mapQuizProgress(existingRow as Record<string, unknown>)
    : {
        quizId,
        userId,
        answers: {},
        wrongIds: [],
        bookmarks: [],
        examAttempts: [],
        updatedAt: new Date().toISOString(),
      };

  const qMap = new Map(bank.questions.map((q) => [q.id, q]));

  if (payload.action === "reset") {
    progress.answers = {};
    progress.wrongIds = [];
    progress.bookmarks = [];
    progress.examAttempts = [];
  } else if (payload.action === "clear_answer") {
    delete progress.answers[payload.questionId];
  } else if (payload.action === "answer") {
    const q = qMap.get(payload.questionId);
    if (q) {
      const normalized = [...new Set(payload.selected)].sort();
      progress.answers[q.id] = normalized;
      const isRight =
        normalized.length === q.answer.length &&
        normalized.every((v, i) => v === [...q.answer].sort()[i]);
      const wrongSet = new Set(progress.wrongIds);
      if (isRight) wrongSet.delete(q.id);
      else wrongSet.add(q.id);
      progress.wrongIds = [...wrongSet];
    }
  } else if (payload.action === "bookmark") {
    const set = new Set(progress.bookmarks);
    if (payload.bookmarked) set.add(payload.questionId);
    else set.delete(payload.questionId);
    progress.bookmarks = [...set];
  } else if (payload.action === "exam_submit") {
    const subset = payload.questionIds
      ? payload.questionIds.map((id) => qMap.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
      : bank.questions;
    const { summary, wrongIds } = gradeExamSubmission(
      subset,
      payload.answers,
      payload.durationSec,
      bank.passThreshold
    );
    progress.examAttempts.unshift(summary);
    const wrongSet = new Set(progress.wrongIds);
    for (const id of wrongIds) wrongSet.add(id);
    progress.wrongIds = [...wrongSet];
  }

  progress.updatedAt = new Date().toISOString();

  await supabase.from("quiz_progress").upsert(
    {
      quiz_id: quizId,
      user_id: userId,
      answers: progress.answers,
      wrong_ids: progress.wrongIds,
      bookmarks: progress.bookmarks,
      exam_attempts: progress.examAttempts,
      updated_at: progress.updatedAt,
    },
    { onConflict: "quiz_id,user_id" }
  );

  return progress;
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
    .map((r) => mapTemplate(r as Record<string, unknown>))
    .filter((t) => (!q ? true : `${t.title} ${t.description} ${t.category} ${t.difficulty}`.toLowerCase().includes(q)));
}

export async function getTemplateBySlugOrId(slugOrId: string): Promise<StudyTemplate | null> {
  const supabase = await createSupabaseServerClient();
  const col = UUID_RE.test(slugOrId) ? "id" : "slug";
  const { data } = await supabase
    .from("templates")
    .select("*")
    .eq(col, slugOrId)
    .eq("status", "published")
    .maybeSingle();
  return data ? mapTemplate(data as Record<string, unknown>) : null;
}

export async function cloneTemplateToUser(templateId: string, user: Profile): Promise<StudyHubDetail | null> {
  const supabase = await createSupabaseServerClient();
  const col = UUID_RE.test(templateId) ? "id" : "slug";
  const { data: tplRow } = await supabase
    .from("templates")
    .select("*")
    .eq(col, templateId)
    .eq("status", "published")
    .maybeSingle();
  if (!tplRow) return null;
  const tpl = mapTemplate(tplRow as Record<string, unknown>);

  await supabase.rpc("increment_template_clone", { tpl_id: tpl.id });

  const today = new Date();
  const startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  return createHub(user, {
    title: tpl.title,
    description: tpl.description,
    category: tpl.category,
    startDate,
    weekdayHours: tpl.payload.weekdayHours || 2,
    weekendHours: tpl.payload.weekendHours || 4,
    restRanges: [],
    isPublic: false,
    includeDp700Quiz: tpl.payload.includeDp700Quiz,
    clonedFromTemplateId: tpl.id,
    exams: (tpl.payload.exams || []).map((ex) => ({
      code: ex.code,
      name: ex.name,
      tag: ex.tag,
      color: ex.color,
      examDate: addDaysISO(startDate, ex.offsetDays || 30),
      examTime: ex.examTime,
      locationName: ex.locationName,
      mapUrl: ex.mapUrl,
      mode: ex.mode,
      estHours: ex.estHours,
      links: ex.links,
      domains: ex.domains,
    })),
  });
}

export async function clonePublicHubToUser(sourceHubId: string, user: Profile): Promise<StudyHubDetail | null> {
  const source = await getHubBySlugOrId(sourceHubId, user.id);
  if (!source || !source.isPublic) return null;

  return createHub(user, {
    title: `${source.title} (Clone)`,
    description: source.description,
    category: source.category,
    startDate: source.startDate,
    weekdayHours: source.weekdayHours,
    weekendHours: source.weekendHours,
    restRanges: source.restRanges,
    isPublic: false,
    includeDp700Quiz: source.quizzes.length > 0,
    exams: source.exams.map((ex) => ({
      code: ex.code,
      name: ex.name,
      tag: ex.tag,
      color: ex.color,
      examDate: ex.examDate,
      examTime: ex.examTime || undefined,
      locationName: ex.locationName || undefined,
      mapUrl: ex.mapUrl || undefined,
      mode: ex.mode,
      estHours: ex.estHours,
      links: ex.links,
      domains: source.domains
        .filter((d) => d.examId === ex.id)
        .map((d) => ({
          title: d.title,
          resourceUrl: d.resourceUrl || undefined,
          resourceLabel: d.resourceLabel || undefined,
          labDescription: d.labDescription || undefined,
          lessons: d.lessons.map((l) => l.label),
        })),
    })),
  });
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const supabase = await createSupabaseServerClient();
  const [
    { data: profiles },
    { data: hubs },
    { data: templates },
    { data: quizzes },
    { data: logs },
  ] = await Promise.all([
    supabase.from("profiles").select("status"),
    supabase.from("study_hubs").select("is_public"),
    supabase.from("templates").select("status, category, clone_count"),
    supabase.from("quiz_banks").select("questions"),
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(40),
  ]);

  const catMap = new Map<string, number>();
  let totalClones = 0;
  let publishedTemplates = 0;
  let pendingTemplates = 0;
  for (const r of templates || []) {
    const row = r as Record<string, unknown>;
    const cat = String(row.category || "other");
    catMap.set(cat, (catMap.get(cat) || 0) + 1);
    totalClones += Number(row.clone_count || 0);
    if (row.status === "published") publishedTemplates++;
    if (row.status === "pending") pendingTemplates++;
  }

  let totalQuestions = 0;
  for (const q of quizzes || []) {
    const arr = (q as Record<string, unknown>).questions;
    if (Array.isArray(arr)) totalQuestions += arr.length;
  }

  return {
    totalUsers: (profiles || []).length,
    activeUsers: (profiles || []).filter((p) => (p as Record<string, unknown>).status === "active").length,
    totalHubs: (hubs || []).length,
    publicHubs: (hubs || []).filter((h) => Boolean((h as Record<string, unknown>).is_public)).length,
    publishedTemplates,
    pendingTemplates,
    totalClones,
    totalQuizzes: (quizzes || []).length,
    totalQuestions,
    categoryBreakdown: [...catMap.entries()].map(([category, count]) => ({ category, count })),
    recentLogs: (logs || []).map((l) => mapAudit(l as Record<string, unknown>)),
  };
}

export async function adminUpdateUser(
  actor: Profile,
  targetUserId: string,
  patch: { role?: UserRole; status?: UserStatus }
): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const update: Record<string, unknown> = {};
  if (patch.role) update.role = patch.role;
  if (patch.status) update.status = patch.status;
  const { data, error } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", targetUserId)
    .select("*")
    .maybeSingle();
  if (error || !data) return null;
  const user = mapProfile(data as Record<string, unknown>);
  await writeAudit(
    actor,
    patch.role ? "user.role_updated" : "user.status_updated",
    "user",
    user.id,
    { targetEmail: user.email, after: { role: user.role, status: user.status } }
  );
  return user;
}

export async function adminCreateTemplate(
  actor: Profile,
  input: {
    title: string;
    description: string;
    category: string;
    difficulty: string;
    isFeatured?: boolean;
    payload: TemplatePayload;
  }
): Promise<StudyTemplate> {
  const supabase = await createSupabaseServerClient();
  const slug = `${slugify(input.title)}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase
    .from("templates")
    .insert({
      slug,
      author_id: actor.id,
      author_name: actor.displayName,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      difficulty: input.difficulty,
      total_hours: input.payload.exams.reduce((s, e) => s + (Number(e.estHours) || 0), 0),
      exam_count: input.payload.exams.length,
      status: "published",
      is_featured: Boolean(input.isFeatured),
      is_official: true,
      clone_count: 0,
      payload: input.payload,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Cannot create template");
  const tpl = mapTemplate(data as Record<string, unknown>);
  await writeAudit(actor, "template.created", "template", tpl.id, { title: tpl.title });
  return tpl;
}

export async function adminUpdateTemplate(
  actor: Profile,
  templateId: string,
  patch: { status?: TemplateStatus; isFeatured?: boolean; title?: string; description?: string }
): Promise<StudyTemplate | null> {
  const supabase = await createSupabaseServerClient();
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.isFeatured !== undefined) update.is_featured = patch.isFeatured;
  if (patch.title !== undefined) update.title = patch.title.trim();
  if (patch.description !== undefined) update.description = patch.description.trim();

  const { data, error } = await supabase
    .from("templates")
    .update(update)
    .eq("id", templateId)
    .select("*")
    .maybeSingle();
  if (error || !data) return null;
  const tpl = mapTemplate(data as Record<string, unknown>);
  await writeAudit(actor, patch.status ? `template.${patch.status}` : "template.updated", "template", tpl.id, {
    title: tpl.title,
    status: tpl.status,
    isFeatured: tpl.isFeatured,
  });
  return tpl;
}

export async function adminDeleteTemplate(actor: Profile, templateId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("templates").select("title").eq("id", templateId).maybeSingle();
  const { error } = await supabase.from("templates").delete().eq("id", templateId);
  if (error) return false;
  await writeAudit(actor, "template.deleted", "template", templateId, {
    title: data ? String((data as Record<string, unknown>).title) : "",
  });
  return true;
}
