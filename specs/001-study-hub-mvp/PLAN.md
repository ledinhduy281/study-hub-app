# Implementation Plan — `001-study-hub-mvp`

## Phased Delivery Plan

| Phase | Goal | Outputs |
|---|---|---|
| **Phase 1 — SDD Foundation** | Establish constitution, specs, repo, and baseline commit | `specs/CONSTITUTION.md`, `specs/001-study-hub-mvp/*.md`, GitHub repo `ledinhduy281/study-hub-app` |
| **Phase 2 — Core & Database** | Scaffold Next.js 15 + Tailwind v4, Postgres/RLS migrations, pure engines + unit tests | `supabase/migrations/0001_initial_schema.sql`, `supabase/seed.sql`, `src/lib/scheduler.ts`, `src/lib/quiz-engine.ts`, `tests/*.test.ts` |
| **Phase 3 — Backend & UI MVP** | Repository facade (Supabase + Local Preview), auth/RBAC, API routes, full interactive UI + Admin Dashboard | `src/lib/data/*`, `src/app/api/**`, `/`, `/login`, `/dashboard`, `/hubs/[slug]`, `/templates`, `/u/[username]`, `/admin` |
| **Phase 4 — Verification & Release** | Pass Vitest, TypeScript, Next.js build, live E2E browser checks (desktop + `390px`), update `TASKS.md`, push to GitHub | Green build, verified E2E flows, updated `TASKS.md` |

## Deployment Path (Production)
1. Create a Supabase project and run `supabase/migrations/0001_initial_schema.sql` (+ optional `supabase/seed.sql`).
2. Configure `.env.local` (locally) or Vercel Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, optional for elevated admin management)
3. Connect `ledinhduy281/study-hub-app` to Vercel and deploy — zero code changes required.
