-- Weekly Cohort Retention Mart (modeled after zero-cost-enterprise-dwh cohort_retention.sql)
WITH activity AS (
  SELECT DISTINCT
    user_id,
    CAST(DATE_TRUNC('week', signup_date) AS DATE) AS activity_week
  FROM {{ ref('slv_learners') }}
  UNION
  SELECT DISTINCT
    owner_id AS user_id,
    CAST(DATE_TRUNC('week', hub_created_date) AS DATE) AS activity_week
  FROM {{ ref('slv_study_activity') }}
  WHERE owner_id IS NOT NULL AND hub_created_date IS NOT NULL
  UNION
  SELECT DISTINCT
    user_id,
    CAST(DATE_TRUNC('week', event_date) AS DATE) AS activity_week
  FROM {{ ref('slv_app_events') }}
  WHERE user_id IS NOT NULL AND event_date IS NOT NULL
),
cohorts AS (
  SELECT
    user_id,
    MIN(activity_week) AS cohort_week
  FROM activity
  GROUP BY user_id
),
counted AS (
  SELECT
    c.cohort_week,
    CAST(DATE_DIFF('week', c.cohort_week, a.activity_week) AS BIGINT) AS weeks_since,
    COUNT(DISTINCT a.user_id) AS active_learners
  FROM activity a
  JOIN cohorts c ON c.user_id = a.user_id
  WHERE a.activity_week >= c.cohort_week
  GROUP BY c.cohort_week, weeks_since
),
cohort_sizes AS (
  SELECT
    cohort_week,
    COUNT(DISTINCT user_id) AS cohort_size
  FROM cohorts
  GROUP BY cohort_week
)
SELECT
  cnt.cohort_week,
  STRFTIME(cnt.cohort_week, '%Y-%m-%d') AS cohort_label,
  cnt.weeks_since,
  '+' || CAST(cnt.weeks_since AS VARCHAR) || 'w' AS period_label,
  cnt.active_learners,
  cs.cohort_size,
  ROUND(CAST(cnt.active_learners AS DOUBLE) / NULLIF(cs.cohort_size, 0), 4) AS retention_rate
FROM counted cnt
JOIN cohort_sizes cs ON cs.cohort_week = cnt.cohort_week
ORDER BY cnt.cohort_week DESC, cnt.weeks_since ASC
