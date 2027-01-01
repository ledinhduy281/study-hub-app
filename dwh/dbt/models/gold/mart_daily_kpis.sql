WITH date_spine AS (
  SELECT CAST(d AS DATE) AS metric_date
  FROM generate_series(
    CAST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') AS DATE) - INTERVAL 30 DAY,
    CAST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') AS DATE) + INTERVAL 14 DAY,
    INTERVAL 1 DAY
  ) AS t(d)
),
user_daily AS (
  SELECT signup_date AS metric_date, COUNT(*) AS new_users
  FROM {{ ref('slv_learners') }}
  GROUP BY signup_date
),
hub_daily AS (
  SELECT
    CAST(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE) AS metric_date,
    COUNT(*) AS new_hubs
  FROM {{ source('bronze', 'brz_study_hubs') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  GROUP BY 1
),
event_daily AS (
  SELECT
    event_date AS metric_date,
    COUNT(*) AS total_events,
    COUNT(DISTINCT user_id) AS active_users
  FROM {{ ref('slv_app_events') }}
  GROUP BY event_date
),
task_daily AS (
  SELECT
    task_date AS metric_date,
    COUNT(*) AS planned_tasks,
    COUNT(*) FILTER (WHERE is_done) AS completed_tasks,
    ROUND(SUM(hours), 2) AS planned_hours,
    ROUND(SUM(completed_hours), 2) AS completed_hours
  FROM {{ ref('slv_study_activity') }}
  WHERE task_date IS NOT NULL
  GROUP BY task_date
),
combined AS (
  SELECT
    d.metric_date,
    COALESCE(u.new_users, 0) AS new_users,
    COALESCE(h.new_hubs, 0) AS new_hubs,
    COALESCE(e.total_events, 0) AS total_events,
    COALESCE(e.active_users, 0) AS active_users,
    COALESCE(t.planned_tasks, 0) AS planned_tasks,
    COALESCE(t.completed_tasks, 0) AS completed_tasks,
    COALESCE(t.planned_hours, 0.0) AS planned_hours,
    COALESCE(t.completed_hours, 0.0) AS completed_hours,
    CASE
      WHEN d.metric_date < CAST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') AS DATE) THEN 1
      ELSE 0
    END AS is_complete
  FROM date_spine d
  LEFT JOIN user_daily u ON u.metric_date = d.metric_date
  LEFT JOIN hub_daily h ON h.metric_date = d.metric_date
  LEFT JOIN event_daily e ON e.metric_date = d.metric_date
  LEFT JOIN task_daily t ON t.metric_date = d.metric_date
)
SELECT
  metric_date,
  new_users,
  new_hubs,
  total_events,
  active_users,
  planned_tasks,
  completed_tasks,
  planned_hours,
  completed_hours,
  is_complete,
  ROUND(AVG(total_events) OVER (ORDER BY metric_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS rolling_7d_events,
  ROUND(AVG(planned_hours) OVER (ORDER BY metric_date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW), 2) AS rolling_7d_planned_hours,
  SUM(new_users) OVER (ORDER BY metric_date) AS cumulative_users_window
FROM combined
ORDER BY metric_date
