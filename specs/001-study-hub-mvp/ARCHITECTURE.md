# Architecture Specification — `001-study-hub-mvp`

## 1. High-Level System Diagram

```mermaid
flowchart LR
  Browser["Next.js Client UI (React 19 + Tailwind v4)"]
  AppRouter["Next.js App Router (RSC + API Route Handlers)"]
  Auth["Auth Guard (getCurrentUser / requireAdmin)"]
  Engines["Pure Engines (scheduler.ts, quiz-engine.ts)"]
  Repo["Repository Facade (src/lib/data/repository.ts)"]
  Supa["Supabase (Auth + Postgres + RLS)"]
  Local["LocalJsonStore (.local-data/db.json)"]

  Browser --> AppRouter
  AppRouter --> Auth
  AppRouter --> Engines
  AppRouter --> Repo
  Repo -->|"When Supabase env set"| Supa
  Repo -->|"Local Preview fallback"| Local
```

## 2. Technology Choices
- **Framework:** Next.js 15 (App Router, TypeScript strict mode) — unified SSR, API Route Handlers, middleware, and seamless Vercel deployment.
- **Styling:** Tailwind CSS v4 + CSS custom properties matching the warm minimalist design tokens defined in `CONSTITUTION.md`.
- **Icons:** `lucide-react` (consistent `1.65px` stroke icons; zero emoji UI chrome).
- **Validation:** `zod` for all API request payloads, JSON quiz bank imports, and hub builder forms.
- **Database & Auth:** Supabase (`@supabase/supabase-js` + `@supabase/ssr`) with Postgres Row Level Security.
- **Testing:** Vitest for fast unit tests on pure domain engines.

## 3. Dual-Runtime Repository Pattern
To allow zero-config local execution and automated E2E testing before Supabase project credentials are provisioned, all persistence flows through a single interface (`src/lib/data/repository.ts`):
- **Production / Supabase Mode** (`isSupabaseConfigured() === true`):
  - Requires `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - Uses Supabase Auth cookies via `@supabase/ssr`, Postgres tables with RLS (`supabase/migrations/0001_initial_schema.sql`), and optional `SUPABASE_SERVICE_ROLE_KEY` exclusively for server-side Admin user management queries.
  - `/api/auth/local` is hard-disabled and returns HTTP `403`.
- **Local Preview Mode** (`isSupabaseConfigured() === false`):
  - Persists to `.local-data/db.json` (gitignored), seeded once from `src/lib/data/seed-data.ts` including the 55-question DP-700 bank, 3 official published templates, 1 pending community template, and 2 demo profiles (`duy` admin, `linh` learner).
  - Active session stored in HTTP-only cookie `sh_local_user`, defaulting to `duy` so the full builder + admin flow works out of the box and switching to `linh` demonstrates `403` RBAC enforcement.

## 4. Security Boundaries
1. Middleware (`src/middleware.ts`) refreshes Supabase Auth sessions on every request when configured and redirects unauthenticated users away from `/dashboard` and `/admin` in Supabase mode.
2. Every API handler under `/api/admin/**` calls `requireAdmin()` first and returns HTTP `401` (unauthenticated) or `403` (not active admin).
3. Public pages (`/templates`, `/u/[username]`) filter strictly for `status = 'published'` templates and `is_public = true` hubs.
4. All user-generated text rendered in React uses automatic escaping; quiz code blocks are rendered inside `<pre><code>` text nodes (no `dangerouslySetInnerHTML`).
5. User JSON exports/imports are size-limited and validated via Zod before persistence.
