# Study Hub Platform — Engineering Constitution

**Version:** 1.0.0  
**Status:** Active  
**Effective Date:** 2026-12-30

This constitution governs all architecture, design, security, and delivery decisions for **`study-hub-app`**. Every feature specification, implementation plan, pull request, and test suite must conform to these principles.

---

## Article I — Spec-Driven Development (SDD) First
1. No production feature or schema change may be implemented without an approved specification in `specs/<NNN-feature>/` containing:
   - `SPEC.md` (personas, user stories, functional requirements, numbered Acceptance Criteria `AC-XX`)
   - `ARCHITECTURE.md` (system boundaries, runtime modes, key trade-offs)
   - `DATA_MODEL.md` (entities, constraints, RLS policy matrix)
   - `API_SPEC.md` (endpoints, Zod schemas, status codes, RBAC)
   - `PLAN.md` & `TASKS.md` (traceable task checklist linked to `AC-XX`)
2. Automated tests and end-to-end verification must map directly back to Acceptance Criteria.
3. Spec revisions happen *before* or *alongside* behavioral code changes — never leave specs stale.

## Article II — Warm Minimalist, Accessible Design System
1. Visual language prioritizes calm readability and focus:
   - Typography: `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) with `system-ui` fallback.
   - Light tokens: `--bg: #F8F8F6`, `--surface: #FFFFFF`, `--surface-2: #F2F1ED`, `--border: #E8E7E3`, `--text: #18181B`, `--muted: #63636E`, `--accent: #0F766E`.
   - Dark tokens: `--bg: #111317`, `--surface: #181B22`, `--surface-2: #20242E`, `--border: #272B35`, `--text: #F2F4F8`, `--muted: #9AA3B2`, `--accent: #2DD4BF`.
2. Zero emojis as structural UI icons — use crisp `lucide-react` stroke icons (`1.6px`–`1.75px`).
3. Contrast ratio ≥ 4.5:1 for normal text in both light and dark modes, visible `:focus-visible` outlines, keyboard navigation on interactive tabs and quizzes, and **zero horizontal overflow at `390×844` mobile viewport**.

## Article III — Security, Privacy & Supabase RLS by Default
1. Every Postgres table in Supabase **must** have Row Level Security (RLS) enabled with explicit least-privilege policies for `anon`, `authenticated`, and `admin` roles.
2. Never expose `SUPABASE_SERVICE_ROLE_KEY` to client bundles or `"use client"` components.
3. All mutating API route handlers validate request bodies with **Zod** and verify ownership or admin role server-side before executing database writes.
4. The Local Preview store fallback (`.local-data/db.json`) is **strictly disabled** whenever `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are configured. `/api/auth/local` must return HTTP `403` in Supabase mode.

## Article IV — Server-Enforced Admin RBAC & Immutable Audit Trail
1. Admin authorization is always checked server-side via `requireAdmin()` (both in `/admin` Server Component and every `/api/admin/**` Route Handler). Client-side hiding of navigation links is UX convenience only, never security.
2. Every privileged mutation (role change, account suspension/activation, template publish/archive/feature/create/delete) must record an entry in `audit_logs` capturing `actor_id`, `action`, `target_type`, `target_id`, `metadata`, and `created_at`.
3. Suspended users (`status = 'suspended'`) are denied mutating actions and admin privileges.

## Article V — Pure Domain Engines & Verification Discipline
1. Scheduling logic (`src/lib/scheduler.ts`) and quiz grading/validation (`src/lib/quiz-engine.ts`) must remain pure, deterministic, framework-agnostic TypeScript modules covered by Vitest unit tests.
2. Before declaring any phase complete:
   - `npm test` must pass 100%
   - `npx tsc --noEmit` must pass with zero errors
   - `npm run build` must succeed cleanly
   - Primary user and admin flows must be verified in a real browser on both desktop (`1280×900`) and mobile (`390×844`).
