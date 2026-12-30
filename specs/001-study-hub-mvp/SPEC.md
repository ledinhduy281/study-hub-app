# 001 — Study Hub Platform MVP Specification

**Feature ID:** `001-study-hub-mvp`  
**Status:** Approved for Implementation  
**Last Updated:** 2026-12-30

## 1. Problem Statement
Learners preparing for multiple certifications or exams often rely on ad-hoc spreadsheets or locked AI chat sites to track daily study tasks, exam locations/times, syllabus progress, and practice quizzes. Friends and study communities want a **self-serve, multi-user platform** where anyone can sign in, build or clone a structured Study Hub with automatic scheduling, practice timed quizzes, share their public roadmap, and where platform operators can moderate community templates and manage users via an Admin Dashboard.

## 2. Personas
| Persona | Description | Core Goals |
|---|---|---|
| **Learner** (`user`) | Self-paced student/engineer preparing for 1–10 exams | Sign in, sync progress across devices, track today's tasks, check off syllabus lessons, take timed practice quizzes. |
| **Creator** (`user`) | Learner who organizes reusable roadmaps & quiz banks | Build custom hubs with exam dates/venues, import JSON question banks, publish hubs at `/u/[username]`, share templates. |
| **Admin** (`admin`) | Platform owner / moderator | Monitor system KPIs, manage user roles & suspension status, approve/publish/feature templates, inspect immutable audit logs. |

## 3. Functional Requirements & User Stories

### FR-1 — Authentication & Multi-Device Sync
- As a Learner, I can sign in with Email/Password or Google OAuth (Supabase Auth) so my hubs, task completion, notes, and quiz progress sync across devices.
- As a local developer previewing before connecting Supabase keys, I can switch between seeded `admin` (`duy@studyhub.local`) and `user` (`linh@studyhub.local`) accounts via `/login` (Local Preview mode only).

### FR-2 — Study Hub Builder & Deterministic Auto-Scheduler
- As a Creator, I can create a Study Hub with a title, description, start date, weekday/weekend daily hour targets, rest date ranges, visibility (`public`/`private`), and 1+ exams (name, short tag, color, exam date, optional time, optional venue & Google Maps link, estimated study hours, official links).
- The system automatically distributes study blocks chronologically into daily plans, respecting rest ranges, exam days, weekday/weekend hour caps, and prioritizing earliest exam deadlines.
- I can re-run Auto-Scheduler or toggle completion of individual tasks at any time.

### FR-3 — Interactive Workspace (`/hubs/[slug]`)
- **Overview (`Tổng quan`):** KPI strip (exams passed/total, tasks completed, hours completed, overall %), Today Focus tasks, Exam Cards with countdown badges, clickable Google Maps venue link, progress bars, Pass/Fail status selector, public/private visibility toggle, shareable URL copy, and JSON progress export.
- **Schedule (`Lịch học`):** Interactive multi-month visual calendar (click day to jump), daily task list filterable by exam or pending status, task checkboxes, **Re-run Auto-Schedule**, and inline quick-add task.
- **Curriculum (`Giáo án`):** Expandable domain accordions with lesson checkboxes, lab descriptions, resource links, auto-saving personal notes, and ability to add custom domains/lessons.
- **Quiz (`Trắc nghiệm`):** Practice mode (instant feedback, source/domain filters, search, shuffle), Timed Mock Exam mode (preset counts & countdown timer, 70% pass threshold, domain breakdown, automatic wrong-answer capture), Review Missed & Bookmarked mode, single & multi-select support, collapsible Case Study context, code blocks, video links, and **Import JSON Question Bank**.

### FR-4 — Public Profiles & Template Library
- `/templates`: Searchable, category-filterable gallery of `published` templates showing exam count, hours, clone count, featured badge, and one-click **Clone to My Hub**.
- `/u/[username]`: Shareable read-only public profile listing the user's `public` Study Hubs with progress summaries, exam venues/dates, and one-click **Clone**.

### FR-5 — Admin Dashboard (`/admin`)
- Strictly restricted to `role = 'admin'` and `status = 'active'`.
- 4 operational tabs: **Overview**, **Users & Roles**, **Templates & Moderation**, **Audit Log**.

## 4. Numbered Acceptance Criteria

| ID | Criterion | Verification Method |
|---|---|---|
| `AC-01` | Unauthenticated or non-admin users cannot access `/admin` or `/api/admin/**` (receive `403` / Access Denied UI). | API check + E2E browser check as `linh` (`user`). |
| `AC-02` | Switching users / signing in works cleanly in Local Preview mode (`/api/auth/local`), and `/api/auth/local` returns `403` when Supabase env vars are configured. | Code audit + E2E browser check. |
| `AC-03` | Users can create a new Study Hub from `/dashboard` with custom exams (including optional time and Google Maps URL), rest dates, and daily hour caps. | E2E browser test. |
| `AC-04` | Auto-Scheduler assigns rest days and exam days first, never schedules tasks on rest/exam days, never exceeds daily capacity by more than rounding tolerance, and allocates hours toward earliest upcoming deadlines. | Vitest unit tests (`tests/scheduler.test.ts`). |
| `AC-05` | Toggling a task checkbox or exam result on `/hubs/[slug]` persists across full page reload. | E2E browser test. |
| `AC-06` | Curriculum domain accordions expand/collapse, lesson checkboxes persist, and personal notes auto-save cleanly. | E2E browser test. |
| `AC-07` | Quiz engine grades single-choice and multi-choice questions accurately, computes domain breakdown, and enforces 70% pass threshold. | Vitest unit tests (`tests/quiz-engine.test.ts`). |
| `AC-08` | Embedded DP-700 quiz bank (`55` questions, Case Study 1, code blocks, Vietnamese explanations) runs in Practice, Timed Exam, and Review modes inside `/hubs/[slug]`. | E2E browser test. |
| `AC-09` | Users can import a valid JSON question bank via the Quiz Import modal; invalid JSON returns structured validation errors. | Vitest unit test + API schema. |
| `AC-10` | `/templates` and `/templates/[slug]` are publicly browsable without login (showing real `clone_count` starting at `0`, zero fake counters), display only `published` templates, support category/search filtering, and using a template creates an independent hub for the signed-in user while incrementing `clone_count`. | E2E browser test. |
| `AC-11` | `/u/[username]` displays only `public` hubs owned by `username`, never exposing `private` hubs. | E2E browser check. |
| `AC-12` | Admin Overview displays accurate KPIs (users, hubs, published templates, pending reviews, total clones, quiz banks) and recent audit activity. | E2E browser check. |
| `AC-13` | Admin can change user role (`user` ↔ `admin`) and status (`active` ↔ `suspended`), with every change recorded in `audit_logs`. | E2E browser test. |
| `AC-14` | Admin can approve/publish `pending` templates, archive/delete templates, toggle `featured`, and create new official templates; every action writes to `audit_logs`. | E2E browser test. |
| `AC-15` | Both Light and Dark themes toggle cleanly with zero flash, `lucide-react` icons only, and high contrast. | E2E visual check. |
| `AC-16` | Mobile viewport (`390×844`) renders `/`, `/dashboard`, `/hubs/[slug]`, and `/admin` with zero horizontal overflow. | E2E browser width check. |
| `AC-17` | UI provides persistent `VI` / `EN` language switching (`sh_lang` cookie for SSR + client context) and uses clear, everyday wording (no `"Nhân bản"`, `"clone"`, or raw `(/u/duy)` path labels in user-facing copy). | E2E browser check on desktop & `390×844`. |

## 5. Out of Scope (v1 MVP)
- Real-time collaborative multi-cursor editing inside one hub.
- Paid subscriptions / Stripe billing.
- Native iOS/Android push notifications (web works responsively as a mobile-friendly site).
- Email SMTP transactional reminders (queued for `002-notifications`).
