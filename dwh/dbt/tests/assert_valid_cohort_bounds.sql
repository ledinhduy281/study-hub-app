-- Singular test: Cohort retention rate must stay in [0, 1] and week 0 must equal 1.0.
SELECT
  cohort_week,
  weeks_since,
  retention_rate
FROM {{ ref('mart_cohort_retention') }}
WHERE retention_rate < 0.0
   OR retention_rate > 1.0001
   OR (weeks_since = 0 AND ABS(retention_rate - 1.0) > 0.0001)
