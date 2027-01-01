SELECT 'bronze' AS layer, 'brz_profiles' AS table_name, COUNT(*) AS row_count, MAX(_loaded_at) AS last_updated_at FROM {{ source('bronze', 'brz_profiles') }}
UNION ALL
SELECT 'bronze', 'brz_study_hubs', COUNT(*), MAX(_loaded_at) FROM {{ source('bronze', 'brz_study_hubs') }}
UNION ALL
SELECT 'bronze', 'brz_schedule_tasks', COUNT(*), MAX(_loaded_at) FROM {{ source('bronze', 'brz_schedule_tasks') }}
UNION ALL
SELECT 'bronze', 'brz_templates', COUNT(*), MAX(_loaded_at) FROM {{ source('bronze', 'brz_templates') }}
UNION ALL
SELECT 'bronze', 'brz_app_events', COUNT(*), MAX(_loaded_at) FROM {{ source('bronze', 'brz_app_events') }}
UNION ALL
SELECT 'bronze', 'brz_sre_http_metrics', COUNT(*), MAX(_loaded_at) FROM {{ source('bronze', 'brz_sre_http_metrics') }}
UNION ALL
SELECT 'silver', 'slv_learners', COUNT(*), MAX(_loaded_at) FROM {{ ref('slv_learners') }}
UNION ALL
SELECT 'silver', 'slv_study_activity', COUNT(*), MAX(_loaded_at) FROM {{ ref('slv_study_activity') }}
UNION ALL
SELECT 'silver', 'slv_quiz_sessions', COUNT(*), MAX(_loaded_at) FROM {{ ref('slv_quiz_sessions') }}
UNION ALL
SELECT 'silver', 'slv_app_events', COUNT(*), MAX(_loaded_at) FROM {{ ref('slv_app_events') }}
UNION ALL
SELECT 'silver', 'slv_sre_requests', COUNT(*), MAX(_loaded_at) FROM {{ ref('slv_sre_requests') }}
UNION ALL
SELECT 'gold', 'mart_daily_kpis', COUNT(*), CAST(MAX(metric_date) AS TIMESTAMPTZ) FROM {{ ref('mart_daily_kpis') }}
UNION ALL
SELECT 'gold', 'mart_category_breakdown', COUNT(*), CURRENT_TIMESTAMP FROM {{ ref('mart_category_breakdown') }}
UNION ALL
SELECT 'gold', 'mart_learner_segments', COUNT(*), MAX(last_active_at) FROM {{ ref('mart_learner_segments') }}
UNION ALL
SELECT 'gold', 'mart_cohort_retention', COUNT(*), CAST(MAX(cohort_week) AS TIMESTAMPTZ) FROM {{ ref('mart_cohort_retention') }}
UNION ALL
SELECT 'gold', 'mart_quiz_mastery', COUNT(*), CURRENT_TIMESTAMP FROM {{ ref('mart_quiz_mastery') }}
UNION ALL
SELECT 'gold', 'mart_sre_golden_signals', COUNT(*), MAX(last_sampled_at) FROM {{ ref('mart_sre_golden_signals') }}
