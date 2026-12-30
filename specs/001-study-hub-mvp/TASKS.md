# Tasks Checklist — `001-study-hub-mvp`

## Phase 1 — SDD Specification
- [x] `T-01` Create repository `ledinhduy281/study-hub-app` (public) and initialize git (`main`)
- [x] `T-02` Write `specs/CONSTITUTION.md`
- [x] `T-03` Write `SPEC.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `API_SPEC.md`, `ADMIN_SPEC.md`, `PLAN.md`, `TASKS.md`

## Phase 2 — Scaffolding, Supabase Schema & Pure Engines
- [x] `T-04` Configure Next.js 15, React 19, TypeScript, Tailwind v4, Vitest, `.env.example`, `public/favicon.svg`
- [x] `T-05` Create `supabase/migrations/0001_initial_schema.sql` with RLS policies (`AC-01`, `AC-10`, `AC-11`, `AC-13`, `AC-14`)
- [x] `T-06` Create `supabase/seed.sql` and copy `dp700-bank.json` (`AC-08`)
- [x] `T-07` Implement `src/types/domain.ts`, `src/lib/scheduler.ts` (`AC-04`), and `src/lib/quiz-engine.ts` (`AC-07`, `AC-09`)
- [x] `T-08` Write & pass Vitest unit tests (`tests/scheduler.test.ts`, `tests/quiz-engine.test.ts`)

## Phase 3 — Data Layer, Auth/RBAC, APIs & UI
- [x] `T-09` Implement Supabase helpers, `getCurrentUser()` / `requireAdmin()`, and `src/middleware.ts` (`AC-01`, `AC-02`)
- [x] `T-10` Implement `seed-data.ts`, `local-store.ts`, `supabase-store.ts`, and unified `repository.ts`
- [x] `T-11` Implement all API Route Handlers (`/api/auth/local`, `/api/hubs/**`, `/api/quizzes/**`, `/api/templates/**`, `/api/admin/**`)
- [x] `T-12` Build warm minimalist design tokens, global shell (`Navbar`, `ThemeToggle`), `/` landing page, and `/login` (`AC-15`)
- [x] `T-13` Build `/dashboard` with Hub Builder modal + Auto-Scheduler (`AC-03`, `AC-04`)
- [x] `T-14` Build `/hubs/[slug]` workspace: Overview, Schedule/Calendar, Curriculum/Notes, QuizRunner + JSON import (`AC-05`, `AC-06`, `AC-08`, `AC-09`)
- [x] `T-15` Build `/templates` library & `/u/[username]` public profile with 1-click Clone (`AC-10`, `AC-11`)
- [x] `T-16` Build `/admin` dashboard: Overview, Users & Roles, Templates & Moderation, Audit Log (`AC-01`, `AC-12`, `AC-13`, `AC-14`)

## Phase 4 — Verification & Release
- [x] `T-17` Pass `npm test`, `npx tsc --noEmit`, and `npm run build`
- [x] `T-18` Verify live flows & RBAC on desktop (`1280×900`) and mobile (`390×844`) zero overflow (`AC-16`)
- [x] `T-19` Push final MVP commit to `origin main` and mark `TASKS.md` complete
