-- Singular test: Total planned & done hours in Gold category mart must reconcile with Silver OBT.
WITH silver AS (
  SELECT
    COALESCE(ROUND(SUM(hours), 2), 0.0) AS planned_hours,
    COALESCE(ROUND(SUM(completed_hours), 2), 0.0) AS done_hours
  FROM {{ ref('slv_study_activity') }}
),
gold_cat AS (
  SELECT
    COALESCE(ROUND(SUM(total_hours), 2), 0.0) AS planned_hours,
    COALESCE(ROUND(SUM(done_hours), 2), 0.0) AS done_hours
  FROM {{ ref('mart_category_breakdown') }}
)
SELECT
  s.planned_hours AS silver_planned,
  g.planned_hours AS gold_planned,
  s.done_hours AS silver_done,
  g.done_hours AS gold_done
FROM silver s
CROSS JOIN gold_cat g
WHERE ABS(s.planned_hours - g.planned_hours) > 0.05
   OR ABS(s.done_hours - g.done_hours) > 0.05
