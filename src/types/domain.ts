export type UserRole = "user" | "admin";
export type UserStatus = "active" | "suspended";
export type ExamMode = "online" | "center";
export type ExamResult = "pass" | "fail" | null;
export type DayType = "study" | "rest" | "exam";
export type TemplateStatus = "draft" | "pending" | "published" | "archived";
export type QuizDomain = "implement" | "ingest" | "monitor" | string;

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  bio: string;
  createdAt: string;
}

export interface RestRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  label: string;
}

export interface ResourceLink {
  label: string;
  url: string;
}

export interface Exam {
  id: string;
  hubId: string;
  code: string;
  name: string;
  tag: string;
  color: string;
  examDate: string; // YYYY-MM-DD
  examTime?: string | null;
  locationName?: string | null;
  mapUrl?: string | null;
  mode: ExamMode;
  estHours: number;
  result: ExamResult;
  links: ResourceLink[];
  isPast?: boolean;
  position: number;
}

export interface ScheduleTask {
  id: string;
  dayId: string;
  hubId: string;
  examId: string;
  title: string;
  hours: number;
  resourceUrl?: string | null;
  tip?: string | null;
  isDone: boolean;
  position: number;
}

export interface ScheduleDay {
  id: string;
  hubId: string;
  date: string; // YYYY-MM-DD
  dayType: DayType;
  examId?: string | null;
  restLabel?: string | null;
  note?: string | null;
  tasks: ScheduleTask[];
}

export interface CurriculumLesson {
  id: string;
  label: string;
  done: boolean;
}

export interface CurriculumDomain {
  id: string;
  hubId: string;
  examId: string;
  title: string;
  resourceUrl?: string | null;
  resourceLabel?: string | null;
  labDescription?: string | null;
  lessons: CurriculumLesson[];
  note: string;
  position: number;
}

export interface CaseStudySection {
  heading: string;
  body: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  sections: CaseStudySection[];
}

export interface QuizQuestion {
  id: string;
  label: string;
  source?: string;
  caseStudy?: string;
  domain: QuizDomain;
  questionType: "single" | "multi";
  question: string;
  code?: string;
  options: Record<string, string>;
  answer: string[];
  videoUrl?: string;
  videoNote?: string;
  explanation: string;
}

export interface QuizBank {
  id: string;
  ownerId: string;
  hubId: string | null;
  title: string;
  description: string;
  sourceUrl?: string | null;
  passThreshold: number;
  caseStudies: Record<string, CaseStudy>;
  questions: QuizQuestion[];
  isPublic: boolean;
  createdAt: string;
}

export interface ExamAttemptSummary {
  id: string;
  date: string;
  total: number;
  correct: number;
  pct: number;
  passed: boolean;
  durationSec: number;
  domainBreakdown: Record<string, { total: number; correct: number }>;
}

export interface QuizProgress {
  quizId: string;
  userId: string;
  answers: Record<string, string[]>;
  wrongIds: string[];
  bookmarks: string[];
  examAttempts: ExamAttemptSummary[];
  updatedAt: string;
}

export interface StudyHub {
  id: string;
  ownerId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  startDate: string;
  weekdayHours: number;
  weekendHours: number;
  restRanges: RestRange[];
  isPublic: boolean;
  clonedFromTemplateId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyHubDetail extends StudyHub {
  owner: Pick<Profile, "id" | "username" | "displayName" | "bio">;
  exams: Exam[];
  days: ScheduleDay[];
  domains: CurriculumDomain[];
  quizzes: Array<{ bank: QuizBank; progress: QuizProgress | null }>;
}

export interface TemplateExamSeed {
  code: string;
  name: string;
  tag: string;
  color: string;
  offsetDays: number;
  examTime?: string;
  locationName?: string;
  mapUrl?: string;
  mode: ExamMode;
  estHours: number;
  links?: ResourceLink[];
  domains?: Array<{
    title: string;
    resourceUrl?: string;
    resourceLabel?: string;
    labDescription?: string;
    lessons: string[];
  }>;
}

export interface TemplatePayload {
  weekdayHours: number;
  weekendHours: number;
  exams: TemplateExamSeed[];
  includeDp700Quiz?: boolean;
}

export interface StudyTemplate {
  id: string;
  slug: string;
  authorId: string;
  authorName?: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  totalHours: number;
  examCount: number;
  status: TemplateStatus;
  isFeatured: boolean;
  isOfficial: boolean;
  cloneCount: number;
  payload: TemplatePayload;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverview {
  totalUsers: number;
  activeUsers: number;
  totalHubs: number;
  publicHubs: number;
  publishedTemplates: number;
  pendingTemplates: number;
  totalClones: number;
  totalQuizzes: number;
  totalQuestions: number;
  categoryBreakdown: Array<{ category: string; count: number }>;
  recentLogs: AuditLog[];
}
