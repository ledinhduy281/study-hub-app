import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { buildSeedDb, type LocalDbSchema } from "@/lib/data/seed-data";
import dp700Raw from "@/lib/data/dp700-bank.json";
import { gradeExamSubmission, parseQuizImport, type ParsedQuizImport } from "@/lib/quiz-engine";
import { addDaysISO, generateSchedule, slugify } from "@/lib/scheduler";
import type {
  AdminOverview,
  AuditLog,
  CurriculumDomain,
  Exam,
  Profile,
  QuizBank,
  QuizProgress,
  RestRange,
  ScheduleDay,
  StudyHub,
  StudyHubDetail,
  StudyTemplate,
  TemplatePayload,
  TemplateStatus,
  UserRole,
  UserStatus,
} from "@/types/domain";

const DB_DIR = path.join(process.cwd(), ".local-data");
const DB_FILE = path.join(DB_DIR, "db.json");

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString("hex")}`;
}

function readDb(): LocalDbSchema {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
    const seed = buildSeedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as LocalDbSchema;
}

function writeDb(db: LocalDbSchema): void {
  fs.mkdirSync(DB_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function addAudit(
  db: LocalDbSchema,
  actor: Profile,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
): AuditLog {
  const entry: AuditLog = {
    id: uid("log"),
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    targetType,
    targetId,
    metadata,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(entry);
  return entry;
}

function buildHubDetail(db: LocalDbSchema, hub: StudyHub, viewerId?: string | null): StudyHubDetail {
  const owner = db.profiles.find((p) => p.id === hub.ownerId) || {
    id: hub.ownerId,
    username: "user",
    displayName: "Learner",
    bio: "",
  };
  const exams = db.exams
    .filter((e) => e.hubId === hub.id)
    .sort((a, b) => a.position - b.position || a.examDate.localeCompare(b.examDate));
  const days = db.days
    .filter((d) => d.hubId === hub.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const domains = db.domains
    .filter((d) => d.hubId === hub.id)
    .sort((a, b) => a.position - b.position);
  const quizzes = db.quizzes
    .filter((q) => q.hubId === hub.id)
    .map((bank) => ({
      bank,
      progress: viewerId
        ? db.quizProgress.find((p) => p.quizId === bank.id && p.userId === viewerId) || null
        : null,
    }));

  return {
    ...hub,
    owner: { id: owner.id, username: owner.username, displayName: owner.displayName, bio: owner.bio },
    exams,
    days,
    domains,
    quizzes,
  };
}

export async function getProfileById(id: string): Promise<Profile | null> {
  const db = readDb();
  return db.profiles.find((p) => p.id === id) || null;
}

export async function getProfileByEmail(email: string): Promise<Profile | null> {
  const db = readDb();
  return db.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) || null;
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const db = readDb();
  return db.profiles.find((p) => p.username.toLowerCase() === username.toLowerCase()) || null;
}

export async function listProfiles(): Promise<Array<Profile & { hubCount: number }>> {
  const db = readDb();
  return db.profiles.map((p) => ({
    ...p,
    hubCount: db.hubs.filter((h) => h.ownerId === p.id).length,
  }));
}

export async function listHubSummaries(ownerId?: string, publicOnly = false) {
  const db = readDb();
  const list = db.hubs.filter((h) => {
    if (ownerId && h.ownerId !== ownerId) return false;
    if (publicOnly && !h.isPublic) return false;
    return true;
  });

  return list
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((hub) => {
      const exams = db.exams.filter((e) => e.hubId === hub.id);
      const tasks = db.days.filter((d) => d.hubId === hub.id).flatMap((d) => d.tasks);
      const totalTasks = tasks.length;
      const doneTasks = tasks.filter((t) => t.isDone).length;
      const totalHours = Math.round(tasks.reduce((s, t) => s + t.hours, 0) * 10) / 10;
      const doneHours = Math.round(tasks.filter((t) => t.isDone).reduce((s, t) => s + t.hours, 0) * 10) / 10;
      const passedExams = exams.filter((e) => e.result === "pass").length;
      const quizCount = db.quizzes.filter((q) => q.hubId === hub.id).length;
      return {
        ...hub,
        examCount: exams.length,
        passedExams,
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

export async function getHubBySlugOrId(slugOrId: string, viewerId?: string | null): Promise<StudyHubDetail | null> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.slug === slugOrId || h.id === slugOrId);
  if (!hub) return null;
  return buildHubDetail(db, hub, viewerId);
}

export interface CreateHubInput {
  title: string;
  description?: string;
  category?: string;
  startDate: string;
  weekdayHours: number;
  weekendHours: number;
  restRanges?: RestRange[];
  isPublic?: boolean;
  exams: Array<{
    code: string;
    name: string;
    tag: string;
    color?: string;
    examDate: string;
    examTime?: string;
    locationName?: string;
    mapUrl?: string;
    mode?: "online" | "center";
    estHours: number;
    links?: Array<{ label: string; url: string }>;
    domains?: Array<{
      title: string;
      resourceUrl?: string;
      resourceLabel?: string;
      labDescription?: string;
      lessons: string[];
    }>;
  }>;
  includeDp700Quiz?: boolean;
  clonedFromTemplateId?: string | null;
}

export async function createHub(owner: Profile, input: CreateHubInput): Promise<StudyHubDetail> {
  const db = readDb();
  const baseSlug = slugify(input.title);
  let slug = baseSlug;
  let counter = 2;
  while (db.hubs.some((h) => h.slug === slug)) {
    slug = `${baseSlug}-${counter++}`;
  }

  const now = new Date().toISOString();
  const hubId = uid("hub");
  const hub: StudyHub = {
    id: hubId,
    ownerId: owner.id,
    slug,
    title: input.title.trim(),
    description: (input.description || "").trim(),
    category: input.category || "data-ai",
    startDate: input.startDate,
    weekdayHours: input.weekdayHours,
    weekendHours: input.weekendHours,
    restRanges: input.restRanges || [],
    isPublic: Boolean(input.isPublic),
    clonedFromTemplateId: input.clonedFromTemplateId || null,
    createdAt: now,
    updatedAt: now,
  };

  const newExams: Exam[] = [];
  const newDomains: CurriculumDomain[] = [];

  input.exams.forEach((ex, idx) => {
    const examId = uid("ex");
    newExams.push({
      id: examId,
      hubId,
      code: ex.code.trim().toUpperCase().slice(0, 8),
      name: ex.name.trim(),
      tag: ex.tag.trim().toUpperCase().slice(0, 14),
      color: ex.color || "#0F766E",
      examDate: ex.examDate,
      examTime: ex.examTime || null,
      locationName: ex.locationName || null,
      mapUrl: ex.mapUrl || null,
      mode: ex.mode || (ex.locationName || ex.mapUrl ? "center" : "online"),
      estHours: Number(ex.estHours) || 12,
      result: null,
      links: ex.links || [],
      position: idx,
    });

    if (ex.domains && ex.domains.length > 0) {
      ex.domains.forEach((d, dIdx) => {
        newDomains.push({
          id: uid("dom"),
          hubId,
          examId,
          title: d.title,
          resourceUrl: d.resourceUrl || null,
          resourceLabel: d.resourceLabel || null,
          labDescription: d.labDescription || null,
          lessons: d.lessons.map((label, lIdx) => ({ id: `l${lIdx + 1}`, label, done: false })),
          note: "",
          position: dIdx,
        });
      });
    } else {
      newDomains.push({
        id: uid("dom"),
        hubId,
        examId,
        title: `${ex.tag} · Core Concepts & Practice`,
        resourceUrl: ex.links?.[0]?.url || null,
        resourceLabel: ex.links?.[0]?.label || null,
        labDescription: "Thực hành lab theo blueprint chính thức và tổng hợp ghi chú sau mỗi bài.",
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

  const draftDays = generateSchedule({
    hubId,
    startDate: hub.startDate,
    weekdayHours: hub.weekdayHours,
    weekendHours: hub.weekendHours,
    restRanges: hub.restRanges,
    exams: newExams,
    domains: newDomains,
  });

  const newDays: ScheduleDay[] = draftDays.map((d) => ({
    ...d,
    hubId,
    tasks: d.tasks.map((t) => ({ ...t, dayId: d.id, hubId })),
  }));

  db.hubs.push(hub);
  db.exams.push(...newExams);
  db.domains.push(...newDomains);
  db.days.push(...newDays);

  if (input.includeDp700Quiz) {
    const parsed = parseQuizImport(dp700Raw, "DP-700 Practice Quiz (55 câu)");
    db.quizzes.push({
      id: uid("quiz"),
      ownerId: owner.id,
      hubId,
      title: "DP-700 Practice Quiz (55 câu)",
      description: parsed.description,
      sourceUrl: parsed.sourceUrl,
      passThreshold: parsed.passThreshold,
      caseStudies: parsed.caseStudies,
      questions: parsed.questions,
      isPublic: hub.isPublic,
      createdAt: now,
    });
  }

  writeDb(db);
  return buildHubDetail(db, hub, owner.id);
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
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) return null;

  if (patch.title !== undefined) hub.title = patch.title.trim();
  if (patch.description !== undefined) hub.description = patch.description.trim();
  if (patch.isPublic !== undefined) {
    hub.isPublic = patch.isPublic;
    db.quizzes.filter((q) => q.hubId === hub.id).forEach((q) => {
      q.isPublic = hub.isPublic;
    });
  }
  if (patch.weekdayHours !== undefined) hub.weekdayHours = patch.weekdayHours;
  if (patch.weekendHours !== undefined) hub.weekendHours = patch.weekendHours;
  if (patch.restRanges !== undefined) hub.restRanges = patch.restRanges;

  if (patch.examUpdate) {
    const ex = db.exams.find((e) => e.id === patch.examUpdate!.examId && e.hubId === hub.id);
    if (ex) {
      if (patch.examUpdate.result !== undefined) ex.result = patch.examUpdate.result;
      if (patch.examUpdate.examDate !== undefined) ex.examDate = patch.examUpdate.examDate;
      if (patch.examUpdate.examTime !== undefined) ex.examTime = patch.examUpdate.examTime;
      if (patch.examUpdate.locationName !== undefined) ex.locationName = patch.examUpdate.locationName;
      if (patch.examUpdate.mapUrl !== undefined) ex.mapUrl = patch.examUpdate.mapUrl;
      if (patch.examUpdate.estHours !== undefined) ex.estHours = patch.examUpdate.estHours;
    }
  }

  if (patch.newExam) {
    const existingCount = db.exams.filter((e) => e.hubId === hub.id).length;
    const examId = uid("ex");
    db.exams.push({
      id: examId,
      hubId: hub.id,
      code: patch.newExam.code.toUpperCase().slice(0, 8),
      name: patch.newExam.name.trim(),
      tag: patch.newExam.tag.toUpperCase().slice(0, 14),
      color: patch.newExam.color || "#0F766E",
      examDate: patch.newExam.examDate,
      examTime: patch.newExam.examTime || null,
      locationName: patch.newExam.locationName || null,
      mapUrl: patch.newExam.mapUrl || null,
      mode: patch.newExam.mode || (patch.newExam.mapUrl ? "center" : "online"),
      estHours: Number(patch.newExam.estHours) || 12,
      result: null,
      links: patch.newExam.links || [],
      position: existingCount,
    });
    db.domains.push({
      id: uid("dom"),
      hubId: hub.id,
      examId,
      title: `${patch.newExam.tag.toUpperCase()} · Core Modules`,
      resourceUrl: patch.newExam.links?.[0]?.url || null,
      resourceLabel: patch.newExam.links?.[0]?.label || null,
      labDescription: "Thực hành lab theo giáo trình chính thức.",
      lessons: [
        { id: "l1", label: "Nắm chắc khái niệm nền tảng", done: false },
        { id: "l2", label: "Thực hành lab & bài tập", done: false },
        { id: "l3", label: "Thi thử & rà soát lỗi sai", done: false },
      ],
      note: "",
      position: 0,
    });
  }

  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return buildHubDetail(db, hub, viewerId);
}

export async function deleteHub(hubId: string): Promise<boolean> {
  const db = readDb();
  const idx = db.hubs.findIndex((h) => h.id === hubId || h.slug === hubId);
  if (idx === -1) return false;
  const realId = db.hubs[idx].id;
  db.hubs.splice(idx, 1);
  db.exams = db.exams.filter((e) => e.hubId !== realId);
  db.days = db.days.filter((d) => d.hubId !== realId);
  db.domains = db.domains.filter((d) => d.hubId !== realId);
  const removedQuizIds = new Set(db.quizzes.filter((q) => q.hubId === realId).map((q) => q.id));
  db.quizzes = db.quizzes.filter((q) => q.hubId !== realId);
  db.quizProgress = db.quizProgress.filter((p) => !removedQuizIds.has(p.quizId));
  writeDb(db);
  return true;
}

export async function rescheduleHub(hubId: string, viewerId: string): Promise<StudyHubDetail | null> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) return null;

  const oldTasks = db.days.filter((d) => d.hubId === hub.id).flatMap((d) => d.tasks);
  const preserveDoneTitles = new Set(
    oldTasks.filter((t) => t.isDone).map((t) => `${t.examId}::${t.title}`)
  );

  const exams = db.exams.filter((e) => e.hubId === hub.id);
  const domains = db.domains.filter((d) => d.hubId === hub.id);
  const draftDays = generateSchedule({
    hubId: hub.id,
    startDate: hub.startDate,
    weekdayHours: hub.weekdayHours,
    weekendHours: hub.weekendHours,
    restRanges: hub.restRanges,
    exams,
    domains,
    preserveDoneTitles,
  });

  db.days = db.days.filter((d) => d.hubId !== hub.id);
  db.days.push(
    ...draftDays.map((d) => ({
      ...d,
      hubId: hub.id,
      tasks: d.tasks.map((t) => ({ ...t, dayId: d.id, hubId: hub.id })),
    }))
  );
  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return buildHubDetail(db, hub, viewerId);
}

export async function getHubMeta(
  slugOrId: string
): Promise<{ id: string; ownerId: string } | null> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === slugOrId || h.slug === slugOrId);
  return hub ? { id: hub.id, ownerId: hub.ownerId } : null;
}

export async function toggleScheduleTask(
  hubId: string,
  taskId: string,
  isDone: boolean
): Promise<{ taskId: string; isDone: boolean }> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) throw new Error("Không tìm thấy Study Hub.");

  let found = false;
  for (const day of db.days) {
    if (day.hubId !== hub.id) continue;
    const task = day.tasks.find((t) => t.id === taskId);
    if (task) {
      task.isDone = isDone;
      found = true;
      break;
    }
  }
  if (!found) throw new Error("Không tìm thấy công việc để cập nhật.");

  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return { taskId, isDone };
}

export async function toggleCurriculumLesson(
  hubId: string,
  domainId: string,
  lessonId: string,
  done: boolean
): Promise<{ domainId: string; lessonId: string; done: boolean }> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) throw new Error("Không tìm thấy Study Hub.");

  const dom = db.domains.find((d) => d.id === domainId && d.hubId === hub.id);
  const lesson = dom?.lessons.find((l) => l.id === lessonId);
  if (!dom || !lesson) throw new Error("Không tìm thấy bài học để cập nhật.");

  lesson.done = done;
  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return { domainId, lessonId, done };
}

export async function mutateSchedule(
  hubId: string,
  payload:
    | { action: "toggle_task"; taskId: string; isDone: boolean }
    | { action: "add_task"; date: string; examId: string; title: string; hours: number; resourceUrl?: string },
  viewerId: string
): Promise<StudyHubDetail | null> {
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) return null;

  if (payload.action === "toggle_task") {
    for (const day of db.days) {
      if (day.hubId !== hub.id) continue;
      const task = day.tasks.find((t) => t.id === payload.taskId);
      if (task) {
        task.isDone = payload.isDone;
        break;
      }
    }
  } else if (payload.action === "add_task") {
    let day = db.days.find((d) => d.hubId === hub.id && d.date === payload.date);
    if (!day) {
      day = {
        id: `${hub.id}-day-${payload.date}`,
        hubId: hub.id,
        date: payload.date,
        dayType: "study",
        examId: null,
        restLabel: null,
        note: null,
        tasks: [],
      };
      db.days.push(day);
    }
    if (day.dayType !== "study") day.dayType = "study";
    day.tasks.push({
      id: uid("task"),
      dayId: day.id,
      hubId: hub.id,
      examId: payload.examId,
      title: payload.title.trim(),
      hours: Math.max(0.5, payload.hours),
      resourceUrl: payload.resourceUrl || null,
      tip: null,
      isDone: false,
      position: day.tasks.length,
    });
  }

  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return buildHubDetail(db, hub, viewerId);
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
  const db = readDb();
  const hub = db.hubs.find((h) => h.id === hubId || h.slug === hubId);
  if (!hub) return null;

  if (payload.action === "toggle_lesson") {
    const dom = db.domains.find((d) => d.id === payload.domainId && d.hubId === hub.id);
    const lesson = dom?.lessons.find((l) => l.id === payload.lessonId);
    if (lesson) lesson.done = payload.done;
  } else if (payload.action === "save_note") {
    const dom = db.domains.find((d) => d.id === payload.domainId && d.hubId === hub.id);
    if (dom) dom.note = payload.note.slice(0, 12000);
  } else if (payload.action === "add_domain") {
    const pos = db.domains.filter((d) => d.hubId === hub.id && d.examId === payload.examId).length;
    db.domains.push({
      id: uid("dom"),
      hubId: hub.id,
      examId: payload.examId,
      title: payload.title.trim(),
      resourceUrl: payload.resourceUrl || null,
      resourceLabel: payload.resourceUrl ? "Tài liệu tham khảo" : null,
      labDescription: payload.labDescription || null,
      lessons: payload.lessons
        .map((l) => l.trim())
        .filter(Boolean)
        .map((label, idx) => ({ id: `l${idx + 1}`, label, done: false })),
      note: "",
      position: pos,
    });
  }

  hub.updatedAt = new Date().toISOString();
  writeDb(db);
  return buildHubDetail(db, hub, viewerId);
}

// Quizzes
export async function listQuizzes(hubId?: string): Promise<QuizBank[]> {
  const db = readDb();
  return db.quizzes.filter((q) => (hubId ? q.hubId === hubId : true));
}

export async function createQuizBank(
  owner: Profile,
  hubId: string | null,
  parsed: ParsedQuizImport,
  isPublic = false
): Promise<QuizBank> {
  const db = readDb();
  const bank: QuizBank = {
    id: uid("quiz"),
    ownerId: owner.id,
    hubId,
    title: parsed.title,
    description: parsed.description,
    sourceUrl: parsed.sourceUrl,
    passThreshold: parsed.passThreshold,
    caseStudies: parsed.caseStudies,
    questions: parsed.questions,
    isPublic,
    createdAt: new Date().toISOString(),
  };
  db.quizzes.push(bank);
  writeDb(db);
  return bank;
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
  const db = readDb();
  const bank = db.quizzes.find((q) => q.id === quizId);
  if (!bank) return null;

  let progress = db.quizProgress.find((p) => p.quizId === quizId && p.userId === userId);
  if (!progress) {
    progress = {
      quizId,
      userId,
      answers: {},
      wrongIds: [],
      bookmarks: [],
      examAttempts: [],
      updatedAt: new Date().toISOString(),
    };
    db.quizProgress.push(progress);
  }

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
  writeDb(db);
  return progress;
}

// Templates
export async function listTemplates(opts?: {
  includeAllStatuses?: boolean;
  category?: string;
  search?: string;
  status?: TemplateStatus;
}): Promise<StudyTemplate[]> {
  const db = readDb();
  const q = (opts?.search || "").trim().toLowerCase();
  return db.templates
    .filter((t) => {
      if (!opts?.includeAllStatuses && t.status !== "published") return false;
      if (opts?.status && t.status !== opts.status) return false;
      if (opts?.category && opts.category !== "all" && t.category !== opts.category) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.category} ${t.difficulty}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.cloneCount - a.cloneCount);
}

export async function getTemplateBySlugOrId(slugOrId: string): Promise<StudyTemplate | null> {
  const db = readDb();
  const tpl = db.templates.find(
    (t) => (t.slug === slugOrId || t.id === slugOrId) && t.status === "published"
  );
  return tpl || null;
}

export async function cloneTemplateToUser(templateId: string, user: Profile): Promise<StudyHubDetail | null> {
  const db = readDb();
  const tpl = db.templates.find((t) => t.id === templateId || t.slug === templateId);
  if (!tpl || tpl.status !== "published") return null;

  const today = new Date();
  const startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  tpl.cloneCount += 1;
  writeDb(db);

  return createHub(user, {
    title: tpl.title,
    description: tpl.description,
    category: tpl.category,
    startDate,
    weekdayHours: tpl.payload.weekdayHours,
    weekendHours: tpl.payload.weekendHours,
    restRanges: [],
    isPublic: false,
    includeDp700Quiz: tpl.payload.includeDp700Quiz,
    clonedFromTemplateId: tpl.id,
    exams: tpl.payload.exams.map((ex) => ({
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
  const db = readDb();
  const sourceHub = db.hubs.find((h) => (h.id === sourceHubId || h.slug === sourceHubId) && h.isPublic);
  if (!sourceHub) return null;

  const exams = db.exams.filter((e) => e.hubId === sourceHub.id);
  const domains = db.domains.filter((d) => d.hubId === sourceHub.id);
  const hasQuiz = db.quizzes.some((q) => q.hubId === sourceHub.id);

  return createHub(user, {
    title: `${sourceHub.title} (Clone)`,
    description: sourceHub.description,
    category: sourceHub.category,
    startDate: sourceHub.startDate,
    weekdayHours: sourceHub.weekdayHours,
    weekendHours: sourceHub.weekendHours,
    restRanges: sourceHub.restRanges,
    isPublic: false,
    includeDp700Quiz: hasQuiz,
    exams: exams.map((ex) => ({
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
      domains: domains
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

// Admin operations
export async function getAdminOverview(): Promise<AdminOverview> {
  const db = readDb();
  const catMap = new Map<string, number>();
  for (const t of db.templates) {
    catMap.set(t.category, (catMap.get(t.category) || 0) + 1);
  }
  return {
    totalUsers: db.profiles.length,
    activeUsers: db.profiles.filter((p) => p.status === "active").length,
    totalHubs: db.hubs.length,
    publicHubs: db.hubs.filter((h) => h.isPublic).length,
    publishedTemplates: db.templates.filter((t) => t.status === "published").length,
    pendingTemplates: db.templates.filter((t) => t.status === "pending").length,
    totalClones: db.templates.reduce((s, t) => s + t.cloneCount, 0),
    totalQuizzes: db.quizzes.length,
    totalQuestions: db.quizzes.reduce((s, q) => s + q.questions.length, 0),
    categoryBreakdown: [...catMap.entries()].map(([category, count]) => ({ category, count })),
    recentLogs: db.auditLogs.slice(0, 40),
  };
}

export async function adminUpdateUser(
  actor: Profile,
  targetUserId: string,
  patch: { role?: UserRole; status?: UserStatus }
): Promise<Profile | null> {
  const db = readDb();
  const user = db.profiles.find((p) => p.id === targetUserId);
  if (!user) return null;

  const before = { role: user.role, status: user.status };
  if (patch.role) user.role = patch.role;
  if (patch.status) user.status = patch.status;

  addAudit(db, actor, patch.role ? "user.role_updated" : "user.status_updated", "user", user.id, {
    targetEmail: user.email,
    before,
    after: { role: user.role, status: user.status },
  });

  writeDb(db);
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
  const db = readDb();
  const now = new Date().toISOString();
  const baseSlug = slugify(input.title);
  let slug = baseSlug;
  let c = 2;
  while (db.templates.some((t) => t.slug === slug)) slug = `${baseSlug}-${c++}`;

  const tpl: StudyTemplate = {
    id: uid("tpl"),
    slug,
    authorId: actor.id,
    authorName: actor.displayName,
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    difficulty: input.difficulty,
    totalHours: input.payload.exams.reduce((s, e) => s + (Number(e.estHours) || 0), 0),
    examCount: input.payload.exams.length,
    status: "published",
    isFeatured: Boolean(input.isFeatured),
    isOfficial: true,
    cloneCount: 0,
    payload: input.payload,
    createdAt: now,
    updatedAt: now,
  };
  db.templates.unshift(tpl);
  addAudit(db, actor, "template.created", "template", tpl.id, { title: tpl.title, category: tpl.category });
  writeDb(db);
  return tpl;
}

export async function adminUpdateTemplate(
  actor: Profile,
  templateId: string,
  patch: { status?: TemplateStatus; isFeatured?: boolean; title?: string; description?: string }
): Promise<StudyTemplate | null> {
  const db = readDb();
  const tpl = db.templates.find((t) => t.id === templateId);
  if (!tpl) return null;

  const before = { status: tpl.status, isFeatured: tpl.isFeatured };
  if (patch.status !== undefined) tpl.status = patch.status;
  if (patch.isFeatured !== undefined) tpl.isFeatured = patch.isFeatured;
  if (patch.title !== undefined) tpl.title = patch.title.trim();
  if (patch.description !== undefined) tpl.description = patch.description.trim();
  tpl.updatedAt = new Date().toISOString();

  const action = patch.status ? `template.${patch.status}` : "template.updated";
  addAudit(db, actor, action, "template", tpl.id, {
    title: tpl.title,
    before,
    after: { status: tpl.status, isFeatured: tpl.isFeatured },
  });
  writeDb(db);
  return tpl;
}

export async function adminDeleteTemplate(actor: Profile, templateId: string): Promise<boolean> {
  const db = readDb();
  const idx = db.templates.findIndex((t) => t.id === templateId);
  if (idx === -1) return false;
  const removed = db.templates[idx];
  db.templates.splice(idx, 1);
  addAudit(db, actor, "template.deleted", "template", removed.id, { title: removed.title });
  writeDb(db);
  return true;
}
