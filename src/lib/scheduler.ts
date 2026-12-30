import type { CurriculumDomain, DayType, Exam, RestRange } from "@/types/domain";

export interface SchedulerTaskDraft {
  id: string;
  examId: string;
  title: string;
  hours: number;
  resourceUrl?: string | null;
  tip?: string | null;
  isDone: boolean;
  position: number;
}

export interface SchedulerDayDraft {
  id: string;
  date: string;
  dayType: DayType;
  examId?: string | null;
  restLabel?: string | null;
  note?: string | null;
  tasks: SchedulerTaskDraft[];
}

export interface AutoScheduleInput {
  hubId: string;
  startDate: string; // YYYY-MM-DD
  weekdayHours: number;
  weekendHours: number;
  restRanges: RestRange[];
  exams: Exam[];
  domains?: CurriculumDomain[];
  preserveDoneTitles?: Set<string>;
}

/** Parse YYYY-MM-DD strictly at local midnight to prevent UTC offset drift. */
export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, delta: number): string {
  const dt = parseLocalDate(iso);
  dt.setDate(dt.getDate() + delta);
  return formatISODate(dt);
}

export function isWeekendISO(iso: string): boolean {
  const dow = parseLocalDate(iso).getDay();
  return dow === 0 || dow === 6;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "study-hub";
}

function getRestLabelForDate(dateISO: string, restRanges: RestRange[]): string | null {
  for (const r of restRanges) {
    if (dateISO >= r.start && dateISO <= r.end) {
      return r.label || "Ngày nghỉ kế hoạch";
    }
  }
  return null;
}

function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

/**
 * Deterministic Auto-Scheduler:
 * 1. Builds timeline from startDate through the latest non-past exam date.
 * 2. Marks exam days and rest ranges first (never assigns tasks on those days).
 * 3. Prioritizes remaining study hours toward the earliest upcoming exam deadline.
 * 4. Respects weekday/weekend hour caps cleanly.
 */
export function generateSchedule(input: AutoScheduleInput): SchedulerDayDraft[] {
  const activeExams = [...input.exams]
    .filter((e) => !e.isPast)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  if (activeExams.length === 0) {
    return [];
  }

  const startISO = input.startDate;
  const endISO = activeExams[activeExams.length - 1].examDate;
  const effectiveEndISO = endISO < startISO ? startISO : endISO;

  // Map exam dates (if multiple exams share a day, keep first)
  const examByDate = new Map<string, Exam>();
  for (const ex of activeExams) {
    if (!examByDate.has(ex.examDate)) {
      examByDate.set(ex.examDate, ex);
    }
  }

  // Remaining hour queue per exam
  const domainTitlesByExam = new Map<string, string[]>();
  const domainUrlByExam = new Map<string, string | null>();
  for (const dom of input.domains || []) {
    const list = domainTitlesByExam.get(dom.examId) || [];
    list.push(dom.title);
    domainTitlesByExam.set(dom.examId, list);
    if (!domainUrlByExam.has(dom.examId) && dom.resourceUrl) {
      domainUrlByExam.set(dom.examId, dom.resourceUrl);
    }
  }

  const examBuckets = activeExams.map((ex) => ({
    exam: ex,
    remaining: Math.max(0, Number(ex.estHours) || 0),
    domainCursor: 0,
    sessionNum: 0,
    titles: domainTitlesByExam.get(ex.id) || [],
    defaultUrl: domainUrlByExam.get(ex.id) || ex.links[0]?.url || null,
  }));

  const days: SchedulerDayDraft[] = [];
  let cursor = startISO;
  let safety = 0;

  while (cursor <= effectiveEndISO && safety < 550) {
    safety++;
    const dayId = `${input.hubId}-day-${cursor}`;
    const examToday = examByDate.get(cursor);

    if (examToday) {
      days.push({
        id: dayId,
        date: cursor,
        dayType: "exam",
        examId: examToday.id,
        restLabel: null,
        note: null,
        tasks: [],
      });
      cursor = addDaysISO(cursor, 1);
      continue;
    }

    const restLabel = getRestLabelForDate(cursor, input.restRanges);
    if (restLabel) {
      days.push({
        id: dayId,
        date: cursor,
        dayType: "rest",
        examId: null,
        restLabel,
        note: null,
        tasks: [],
      });
      cursor = addDaysISO(cursor, 1);
      continue;
    }

    const cap = isWeekendISO(cursor) ? input.weekendHours : input.weekdayHours;
    let remainingCap = Math.max(0.5, cap);
    const tasks: SchedulerTaskDraft[] = [];
    let pos = 0;

    // Pick exams whose exam date is strictly after today, earliest first
    const eligible = examBuckets.filter(
      (b) => b.exam.examDate > cursor && b.remaining > 0.01
    );

    for (const bucket of eligible) {
      if (remainingCap < 0.5) break;
      const take = Math.min(remainingCap, bucket.remaining);
      const rounded = roundHalf(Math.max(0.5, take));
      const finalHours = Math.min(remainingCap, rounded);
      if (finalHours <= 0) break;

      bucket.sessionNum += 1;
      let title: string;
      const isSelfStudy = bucket.exam.code === "GOAL";
      const isFinalReview = bucket.remaining - finalHours <= 0.25 && bucket.exam.estHours >= 4;
      if (isFinalReview) {
        title = isSelfStudy
          ? `${bucket.exam.tag}: Tổng ôn & hệ thống kiến thức`
          : `${bucket.exam.tag}: Tổng ôn & làm đề thi thử (Mock)`;
      } else if (bucket.titles.length > 0) {
        const dTitle = bucket.titles[bucket.domainCursor % bucket.titles.length];
        bucket.domainCursor += 1;
        title = `${bucket.exam.tag} — ${dTitle}`;
      } else {
        title = `${bucket.exam.tag}: Phiên học #${bucket.sessionNum}`;
      }

      const taskKey = `${bucket.exam.id}::${title}`;
      tasks.push({
        id: `${dayId}-t${pos + 1}`,
        examId: bucket.exam.id,
        title,
        hours: Math.round(finalHours * 100) / 100,
        resourceUrl: bucket.defaultUrl,
        tip: isFinalReview
          ? isSelfStudy
            ? "Tổng hợp lại các ghi chú quan trọng và điểm cần nhớ."
            : "Luyện đề không tra tài liệu; ghi lại các câu sai để ôn lại."
          : isSelfStudy
            ? "Ghi lại 3 ý chính sau mỗi phiên học để dễ ôn lại."
            : "Tóm tắt 3 ý chính sau mỗi phiên học và làm nhanh 5–10 câu kiểm tra.",
        isDone: input.preserveDoneTitles ? input.preserveDoneTitles.has(taskKey) : false,
        position: pos,
      });

      bucket.remaining = Math.max(0, Math.round((bucket.remaining - finalHours) * 100) / 100);
      remainingCap = Math.max(0, Math.round((remainingCap - finalHours) * 100) / 100);
      pos += 1;
    }

    days.push({
      id: dayId,
      date: cursor,
      dayType: "study",
      examId: null,
      restLabel: null,
      note:
        tasks.length === 0
          ? "Đã hoàn thành phân bổ giờ mục tiêu — dùng để nghỉ hoặc luyện đề bổ sung."
          : null,
      tasks,
    });

    cursor = addDaysISO(cursor, 1);
  }

  return days;
}

/**
 * Computes a realistic target finish date starting from `startDate`
 * given total study hours and weekday/weekend capacity.
 */
export function estimateFinishDateISO(
  startDate: string,
  totalHours: number,
  weekdayHours: number,
  weekendHours: number
): string {
  const safeTotal = Math.max(0.5, Number(totalHours) || 1);
  const wd = Math.max(0.5, Number(weekdayHours) || 1.5);
  const we = Math.max(0.5, Number(weekendHours) || 2.5);

  let cursor = startDate;
  let accumulated = 0;
  let safety = 0;

  while (accumulated < safeTotal && safety < 365) {
    accumulated += isWeekendISO(cursor) ? we : wd;
    cursor = addDaysISO(cursor, 1);
    safety++;
  }

  return cursor;
}
