# Spec 003 — Isolated Admin Studio & GCP Medallion Data Warehouse

**Status:** Approved for implementation  
**Feature ID:** `003-gcp-admin-warehouse`  
**GCP Project:** `erudite-skill-273102` (`us-central1`)  
**Trial Cutoff Date:** **`2027-01-26`** (1-click Kill Switch + teardown script)

## 1. Objectives
1. **Isolated Admin Access:** `/admin` on `https://study-hub-app-by-ktane.vercel.app/admin` is completely decoupled from the main learner app:
   - Zero links/buttons pointing to `/admin` anywhere in the main app (`Navbar`, footer, menus).
   - Separate standalone authentication (`username: admin`, salted bcrypt password hash stored in private `app_auth.admin_credentials` schema on Supabase, mirrored in GitHub Secrets).
   - Signed HMAC-SHA256 `HttpOnly; Secure; SameSite=Strict` session cookie (`sh_admin_session`, 12h TTL).
2. **Full GCP Medallion Data Pipeline & Modeling:**
   - Source: Supabase operational tables (10 tables + new `public.app_events` telemetry table).
   - Bronze (`studyhub_raw`): NDJSON snapshots archived in `gs://studyhub-lake-erudite-skill-273102` (30-day lifecycle TTL) and loaded into BigQuery with explicit schemas.
   - Silver (`studyhub_staging`): 11 Dataform SQLX views applying column pruning, `TRIM`, `SAFE_CAST`, `SAFE.PARSE_JSON`, `JSON_VALUE`, and `QUALIFY ROW_NUMBER()` deduplication.
   - Gold (`studyhub_marts`): Star Schema (`dim_date`, `dim_users`, `dim_hubs`, `dim_templates`, `fact_study_tasks`, `fact_user_events`, `fact_quiz_activity`) and BI marts (`mart_daily_kpis`, `mart_category_breakdown`, `mart_user_engagement`, `mart_pipeline_health`) plus Dataform assertions.
   - Orchestration: Cloud Run Job `studyhub-elt-ingest` triggered every 6 hours by Cloud Scheduler `studyhub-elt-schedule` (invokes real GCP Dataform `CompilationResult` + `WorkflowInvocation`).
3. **Dedicated GCP Admin Backend (`studyhub-admin-api`):**
   - Cloud Run FastAPI service (`min-instances=0`, `max-instances=2`, authenticated via 256-bit `X-Admin-Internal-Secret`).
   - Serves analytics dashboard metrics, read-only **BigQuery Advanced SQL Workbench** (CTEs, Window Functions, `QUALIFY`, `UNNEST`, dry-run bytes estimate, 500 MB `maximumBytesBilled` safety cap, 500 row cap), manual pipeline sync trigger, and the **2027-01-26 Kill Switch**.
4. **GCP Free Trial Kill Switch (`2027-01-26`):**
   - Single toggle on `/admin` pauses/resumes Cloud Scheduler `studyhub-elt-schedule` and flips `app_auth.admin_settings.gcp_pipeline.enabled`.
   - When disabled (or after `auto_cutoff_date` UTC), both ELT job and BigQuery API endpoints exit gracefully without running any billed jobs.
   - Optional interactive script `gcp/scripts/teardown-gcp.sh` removes all `studyhub-*` GCP resources safely without touching unrelated datasets (`raw`, `staging`, `marts`, `ml`).

## 2. Security Constraints
- `public.app_events` allows `INSERT` only (`anon, authenticated`); zero `SELECT/UPDATE/DELETE` policies.
- All admin RPCs live in `public` as `SECURITY DEFINER` with `SET search_path = ''`, checking bcrypt-hashed `p_secret` inside private `app_auth.check_internal_secret(p_secret)`.
- SQL Workbench rejects DDL/DML/multi-statement mutations both client-side and server-side on Cloud Run.
- No plaintext passwords or secrets committed to Git.
