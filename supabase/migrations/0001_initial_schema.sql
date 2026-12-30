-- Study Hub Platform — Hardened Initial Schema & Row Level Security (001-study-hub-mvp)
-- Follows Supabase security checklist: private helper schema, explicit TO clauses,
-- (select auth.uid()), WITH CHECK on UPDATE, no self-escalation on profiles.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema for SECURITY DEFINER helpers (never exposed via Data API)
CREATE SCHEMA IF NOT EXISTS app_auth;
REVOKE ALL ON SCHEMA app_auth FROM PUBLIC;
GRANT USAGE ON SCHEMA app_auth TO anon, authenticated;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  bio text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. STUDY HUBS
CREATE TABLE IF NOT EXISTS public.study_hubs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'data-ai',
  start_date date NOT NULL,
  weekday_hours numeric(4,2) NOT NULL DEFAULT 3 CHECK (weekday_hours >= 0.5 AND weekday_hours <= 12),
  weekend_hours numeric(4,2) NOT NULL DEFAULT 5 CHECK (weekend_hours >= 0.5 AND weekend_hours <= 16),
  rest_ranges jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  cloned_from_template_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_hubs_owner ON public.study_hubs(owner_id);
CREATE INDEX IF NOT EXISTS idx_study_hubs_public ON public.study_hubs(is_public) WHERE is_public = true;

-- 3. EXAMS
CREATE TABLE IF NOT EXISTS public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_id uuid NOT NULL REFERENCES public.study_hubs(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  tag text NOT NULL,
  color text NOT NULL DEFAULT '#0F766E',
  exam_date date NOT NULL,
  exam_time text NULL,
  location_name text NULL,
  map_url text NULL,
  mode text NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'center')),
  est_hours numeric(5,2) NOT NULL DEFAULT 20,
  result text NULL CHECK (result IN ('pass', 'fail') OR result IS NULL),
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_past boolean NOT NULL DEFAULT false,
  position int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_exams_hub ON public.exams(hub_id);

-- 4. SCHEDULE DAYS
CREATE TABLE IF NOT EXISTS public.schedule_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_id uuid NOT NULL REFERENCES public.study_hubs(id) ON DELETE CASCADE,
  date date NOT NULL,
  day_type text NOT NULL CHECK (day_type IN ('study', 'rest', 'exam')),
  exam_id uuid NULL REFERENCES public.exams(id) ON DELETE SET NULL,
  rest_label text NULL,
  note text NULL,
  UNIQUE (hub_id, date)
);

CREATE INDEX IF NOT EXISTS idx_schedule_days_hub ON public.schedule_days(hub_id, date);

-- 5. SCHEDULE TASKS
CREATE TABLE IF NOT EXISTS public.schedule_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id uuid NOT NULL REFERENCES public.schedule_days(id) ON DELETE CASCADE,
  hub_id uuid NOT NULL REFERENCES public.study_hubs(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  title text NOT NULL,
  hours numeric(4,2) NOT NULL DEFAULT 1.5,
  resource_url text NULL,
  tip text NULL,
  is_done boolean NOT NULL DEFAULT false,
  position int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_schedule_tasks_hub ON public.schedule_tasks(hub_id);
CREATE INDEX IF NOT EXISTS idx_schedule_tasks_day ON public.schedule_tasks(day_id);

-- 6. CURRICULUM DOMAINS
CREATE TABLE IF NOT EXISTS public.curriculum_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_id uuid NOT NULL REFERENCES public.study_hubs(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  title text NOT NULL,
  resource_url text NULL,
  resource_label text NULL,
  lab_description text NULL,
  lessons jsonb NOT NULL DEFAULT '[]'::jsonb,
  note text NOT NULL DEFAULT '',
  position int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_curriculum_domains_hub ON public.curriculum_domains(hub_id);

-- 7. QUIZ BANKS
CREATE TABLE IF NOT EXISTS public.quiz_banks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hub_id uuid NULL REFERENCES public.study_hubs(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  source_url text NULL,
  pass_threshold int NOT NULL DEFAULT 70 CHECK (pass_threshold >= 10 AND pass_threshold <= 100),
  case_studies jsonb NOT NULL DEFAULT '{}'::jsonb,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_banks_hub ON public.quiz_banks(hub_id);

-- 8. QUIZ PROGRESS
CREATE TABLE IF NOT EXISTS public.quiz_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.quiz_banks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  wrong_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  bookmarks jsonb NOT NULL DEFAULT '[]'::jsonb,
  exam_attempts jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quiz_id, user_id)
);

-- 9. TEMPLATES (author_id nullable so official platform templates can exist before signup)
CREATE TABLE IF NOT EXISTS public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  author_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT 'Study Hub Team',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'data-ai',
  difficulty text NOT NULL DEFAULT 'Intermediate',
  total_hours numeric(5,1) NOT NULL DEFAULT 0,
  exam_count int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'published', 'archived')),
  is_featured boolean NOT NULL DEFAULT false,
  is_official boolean NOT NULL DEFAULT false,
  clone_count int NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_templates_status ON public.templates(status);

-- 10. AUDIT LOGS (IMMUTABLE)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ==========================================
-- PRIVATE SECURITY DEFINER HELPERS (app_auth)
-- ==========================================
CREATE OR REPLACE FUNCTION app_auth.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (select auth.uid()) AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION app_auth.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (select auth.uid()) AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION app_auth.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
  SELECT role FROM public.profiles WHERE id = (select auth.uid());
$$;

CREATE OR REPLACE FUNCTION app_auth.current_user_status()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
  SELECT status FROM public.profiles WHERE id = (select auth.uid());
$$;

-- Trigger: auto-create profile on signup; first registered user becomes admin
CREATE OR REPLACE FUNCTION app_auth.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
DECLARE
  base_username text;
  assigned_role text;
BEGIN
  base_username := lower(regexp_replace(split_part(COALESCE(NEW.email, 'learner'), '@', 1), '[^a-z0-9]+', '-', 'g'));
  IF base_username = '' THEN
    base_username := 'learner';
  END IF;

  SELECT CASE WHEN count(*) = 0 THEN 'admin' ELSE 'user' END
  INTO assigned_role
  FROM public.profiles;

  INSERT INTO public.profiles (id, username, display_name, email, role, status)
  VALUES (
    NEW.id,
    base_username || '-' || substring(NEW.id::text, 1, 6),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'Learner'), '@', 1)),
    COALESCE(NEW.email, ''),
    assigned_role,
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Atomic template clone counter increment
CREATE OR REPLACE FUNCTION app_auth.increment_template_clone(tpl_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_auth
AS $$
BEGIN
  IF (select auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  UPDATE public.templates
  SET clone_count = clone_count + 1, updated_at = now()
  WHERE id = tpl_id AND status = 'published';
END;
$$;

-- Public RPC wrapper restricted to authenticated role
CREATE OR REPLACE FUNCTION public.increment_template_clone(tpl_id uuid)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, app_auth
AS $$
  SELECT app_auth.increment_template_clone(tpl_id);
$$;

REVOKE ALL ON FUNCTION app_auth.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION app_auth.is_active_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION app_auth.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION app_auth.current_user_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION app_auth.increment_template_clone(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_template_clone(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION app_auth.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION app_auth.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION app_auth.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION app_auth.current_user_status() TO authenticated;
GRANT EXECUTE ON FUNCTION app_auth.increment_template_clone(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_template_clone(uuid) TO authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE app_auth.handle_new_user();

-- ==========================================
-- EXPOSE TABLES TO DATA API + ENABLE RLS
-- ==========================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles, public.study_hubs, public.exams, public.schedule_days, public.schedule_tasks, public.curriculum_domains, public.quiz_banks, public.templates TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profiles, public.study_hubs, public.exams, public.schedule_days, public.schedule_tasks, public.curriculum_domains, public.quiz_banks, public.quiz_progress, public.templates TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_hubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES (public read for /u/[username]; prevent self role/status escalation)
CREATE POLICY "profiles_select_all" ON public.profiles
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "profiles_update_self_safe" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK (
    (select auth.uid()) = id
    AND role = app_auth.current_user_role()
    AND status = app_auth.current_user_status()
  );

CREATE POLICY "profiles_update_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (app_auth.is_admin())
  WITH CHECK (app_auth.is_admin());

CREATE POLICY "profiles_delete_admin" ON public.profiles
  FOR DELETE TO authenticated
  USING (app_auth.is_admin());

-- STUDY HUBS
CREATE POLICY "hubs_select" ON public.study_hubs
  FOR SELECT TO anon, authenticated
  USING (is_public = true OR owner_id = (select auth.uid()) OR app_auth.is_admin());

CREATE POLICY "hubs_insert" ON public.study_hubs
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND app_auth.is_active_user());

CREATE POLICY "hubs_update" ON public.study_hubs
  FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()) OR app_auth.is_admin())
  WITH CHECK (owner_id = (select auth.uid()) OR app_auth.is_admin());

CREATE POLICY "hubs_delete" ON public.study_hubs
  FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()) OR app_auth.is_admin());

-- EXAMS
CREATE POLICY "exams_select" ON public.exams
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.is_public OR h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "exams_insert" ON public.exams
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "exams_update" ON public.exams
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "exams_delete" ON public.exams
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

-- SCHEDULE DAYS
CREATE POLICY "schedule_days_select" ON public.schedule_days
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.is_public OR h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_days_insert" ON public.schedule_days
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_days_update" ON public.schedule_days
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_days_delete" ON public.schedule_days
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

-- SCHEDULE TASKS
CREATE POLICY "schedule_tasks_select" ON public.schedule_tasks
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.is_public OR h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_tasks_insert" ON public.schedule_tasks
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_tasks_update" ON public.schedule_tasks
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "schedule_tasks_delete" ON public.schedule_tasks
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

-- CURRICULUM DOMAINS
CREATE POLICY "curriculum_domains_select" ON public.curriculum_domains
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.is_public OR h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "curriculum_domains_insert" ON public.curriculum_domains
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "curriculum_domains_update" ON public.curriculum_domains
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

CREATE POLICY "curriculum_domains_delete" ON public.curriculum_domains
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND (h.owner_id = (select auth.uid()) OR app_auth.is_admin())));

-- QUIZ BANKS
CREATE POLICY "quiz_banks_select" ON public.quiz_banks
  FOR SELECT TO anon, authenticated
  USING (
    is_public = true
    OR owner_id = (select auth.uid())
    OR app_auth.is_admin()
    OR EXISTS (SELECT 1 FROM public.study_hubs h WHERE h.id = hub_id AND h.is_public = true)
  );

CREATE POLICY "quiz_banks_insert" ON public.quiz_banks
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND app_auth.is_active_user());

CREATE POLICY "quiz_banks_update" ON public.quiz_banks
  FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()) OR app_auth.is_admin())
  WITH CHECK (owner_id = (select auth.uid()) OR app_auth.is_admin());

CREATE POLICY "quiz_banks_delete" ON public.quiz_banks
  FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()) OR app_auth.is_admin());

-- QUIZ PROGRESS
CREATE POLICY "quiz_progress_select" ON public.quiz_progress
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR app_auth.is_admin());

CREATE POLICY "quiz_progress_insert" ON public.quiz_progress
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "quiz_progress_update" ON public.quiz_progress
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) OR app_auth.is_admin())
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "quiz_progress_delete" ON public.quiz_progress
  FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()) OR app_auth.is_admin());

-- TEMPLATES
CREATE POLICY "templates_select" ON public.templates
  FOR SELECT TO anon, authenticated
  USING (status = 'published' OR author_id = (select auth.uid()) OR app_auth.is_admin());

CREATE POLICY "templates_insert" ON public.templates
  FOR INSERT TO authenticated
  WITH CHECK (
    (author_id = (select auth.uid()) AND status IN ('draft', 'pending') AND app_auth.is_active_user())
    OR app_auth.is_admin()
  );

CREATE POLICY "templates_update" ON public.templates
  FOR UPDATE TO authenticated
  USING ((author_id = (select auth.uid()) AND status = 'draft') OR app_auth.is_admin())
  WITH CHECK ((author_id = (select auth.uid()) AND status IN ('draft', 'pending')) OR app_auth.is_admin());

CREATE POLICY "templates_delete" ON public.templates
  FOR DELETE TO authenticated
  USING ((author_id = (select auth.uid()) AND status = 'draft') OR app_auth.is_admin());

-- AUDIT LOGS (IMMUTABLE)
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (app_auth.is_admin());

CREATE POLICY "audit_logs_insert_admin" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (app_auth.is_admin());
