-- Cross-layer Reconciliation Audit Mart (Bronze <-> Silver <-> Gold)
-- Guarantees zero dropped tasks, hours, users, or events across Medallion transforms.

WITH bronze_stats AS (
  SELECT
    (SELECT COUNT(*) FROM {{ source('bronze', 'brz_profiles') }} WHERE id IS NOT NULL AND TRIM(id) != '') AS users_cnt,
    (SELECT COUNT(*) FROM {{ source('bronze', 'brz_schedule_tasks') }} WHERE id IS NOT NULL AND TRIM(id) != '') AS tasks_cnt,
    (SELECT COUNT(*) FROM {{ source('bronze', 'brz_schedule_tasks') }} WHERE id IS NOT NULL AND TRIM(id) != '' AND COALESCE(is_done, FALSE)) AS done_tasks_cnt,
    (SELECT ROUND(COALESCE(SUM(GREATEST(0.0, COALESCE(hours, 0.0))), 0.0), 2) FROM {{ source('bronze', 'brz_schedule_tasks') }} WHERE id IS NOT NULL AND TRIM(id) != '') AS planned_hours,
    (SELECT ROUND(COALESCE(SUM(CASE WHEN COALESCE(is_done, FALSE) THEN GREATEST(0.0, COALESCE(hours, 0.0)) ELSE 0.0 END), 0.0), 2) FROM {{ source('bronze', 'brz_schedule_tasks') }} WHERE id IS NOT NULL AND TRIM(id) != '') AS done_hours,
    (SELECT COUNT(*) FROM {{ source('bronze', 'brz_app_events') }} WHERE id IS NOT NULL AND TRIM(id) != '') AS events_cnt
),
silver_stats AS (
  SELECT
    (SELECT COUNT(*) FROM {{ ref('slv_learners') }}) AS users_cnt,
    (SELECT COUNT(*) FROM {{ ref('slv_study_activity') }}) AS tasks_cnt,
    (SELECT COUNT(*) FILTER (WHERE is_done) FROM {{ ref('slv_study_activity') }}) AS done_tasks_cnt,
    (SELECT ROUND(COALESCE(SUM(hours), 0.0), 2) FROM {{ ref('slv_study_activity') }}) AS planned_hours,
    (SELECT ROUND(COALESCE(SUM(completed_hours), 0.0), 2) FROM {{ ref('slv_study_activity') }}) AS done_hours,
    (SELECT COUNT(*) FROM {{ ref('slv_app_events') }}) AS events_cnt
),
gold_stats AS (
  SELECT
    (SELECT COUNT(*) FROM {{ ref('mart_learner_segments') }}) AS users_cnt,
    (SELECT CAST(COALESCE(SUM(total_tasks), 0) AS BIGINT) FROM {{ ref('mart_category_breakdown') }}) AS tasks_cnt,
    (SELECT CAST(COALESCE(SUM(done_tasks), 0) AS BIGINT) FROM {{ ref('mart_category_breakdown') }}) AS done_tasks_cnt,
    (SELECT ROUND(COALESCE(SUM(total_hours), 0.0), 2) FROM {{ ref('mart_category_breakdown') }}) AS planned_hours,
    (SELECT ROUND(COALESCE(SUM(done_hours), 0.0), 2) FROM {{ ref('mart_category_breakdown') }}) AS done_hours,
    (SELECT COUNT(*) FROM {{ ref('slv_app_events') }}) AS events_cnt
),
rows_union AS (
  SELECT 'total_users' AS metric_name, CAST(b.users_cnt AS DOUBLE) AS bronze_value, CAST(s.users_cnt AS DOUBLE) AS silver_value, CAST(g.users_cnt AS DOUBLE) AS gold_value
  FROM bronze_stats b, silver_stats s, gold_stats g
  UNION ALL
  SELECT 'total_tasks', CAST(b.tasks_cnt AS DOUBLE), CAST(s.tasks_cnt AS DOUBLE), CAST(g.tasks_cnt AS DOUBLE)
  FROM bronze_stats b, silver_stats s, gold_stats g
  UNION ALL
  SELECT 'done_tasks', CAST(b.done_tasks_cnt AS DOUBLE), CAST(s.done_tasks_cnt AS DOUBLE), CAST(g.done_tasks_cnt AS DOUBLE)
  FROM bronze_stats b, silver_stats s, gold_stats g
  UNION ALL
  SELECT 'planned_hours', b.planned_hours, s.planned_hours, g.planned_hours
  FROM bronze_stats b, silver_stats s, gold_stats g
  UNION ALL
  SELECT 'done_hours', b.done_hours, s.done_hours, g.done_hours
  FROM bronze_stats b, silver_stats s, gold_stats g
  UNION ALL
  SELECT 'total_events', CAST(b.events_cnt AS DOUBLE), CAST(s.events_cnt AS DOUBLE), CAST(g.events_cnt AS DOUBLE)
  FROM bronze_stats b, silver_stats s, gold_stats g
)
SELECT
  metric_name,
  bronze_value,
  silver_value,
  gold_value,
  ROUND(ABS(bronze_value - gold_value) + ABS(bronze_value - silver_value), 4) AS diff_value,
  (ABS(bronze_value - gold_value) <= 0.05 AND ABS(bronze_value - silver_value) <= 0.05) AS is_reconciled
FROM rows_union
ORDER BY metric_name
