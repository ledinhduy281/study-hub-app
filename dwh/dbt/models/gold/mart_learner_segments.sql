-- RFM-inspired Learner Segmentation Mart (zero raw PII: uses email_domain only)
-- R = Recency (days since last activity)
-- F = Frequency (events + tasks completed)
-- M = Mastery/Effort (hours completed + mock exam attempts)

WITH hub_agg AS (
  SELECT
    TRIM(h.owner_id) AS user_id,
    COUNT(DISTINCT h.id) AS hub_count,
    COUNT(DISTINCT h.id) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM {{ source('bronze', 'brz_exams') }} e
        WHERE e.hub_id = h.id AND UPPER(TRIM(COALESCE(e.code, ''))) = 'GOAL'
      )
      AND NOT EXISTS (
        SELECT 1 FROM {{ source('bronze', 'brz_exams') }} e
        WHERE e.hub_id = h.id AND UPPER(TRIM(COALESCE(e.code, ''))) != 'GOAL'
      )
    ) AS self_study_hub_count,
    MAX(h.updated_at) AS last_hub_at
  FROM {{ source('bronze', 'brz_study_hubs') }} h
  WHERE h.owner_id IS NOT NULL
  GROUP BY h.owner_id
),
task_agg AS (
  SELECT
    owner_id AS user_id,
    COUNT(*) AS total_tasks,
    COUNT(*) FILTER (WHERE is_done) AS done_tasks,
    ROUND(SUM(hours), 2) AS total_hours,
    ROUND(SUM(completed_hours), 2) AS done_hours
  FROM {{ ref('slv_study_activity') }}
  WHERE owner_id IS NOT NULL
  GROUP BY owner_id
),
event_agg AS (
  SELECT
    user_id,
    COUNT(*) AS event_count,
    MAX(created_at) AS last_event_at
  FROM {{ ref('slv_app_events') }}
  WHERE user_id IS NOT NULL
  GROUP BY user_id
),
quiz_agg AS (
  SELECT
    learner_id AS user_id,
    COALESCE(SUM(answered_count), 0) AS quiz_answered_count,
    COALESCE(SUM(attempt_count), 0) AS quiz_mock_attempts,
    MAX(progress_updated_at) AS last_quiz_at
  FROM {{ ref('slv_quiz_sessions') }}
  WHERE learner_id IS NOT NULL
  GROUP BY learner_id
),
base AS (
  SELECT
    l.user_id,
    l.username,
    l.display_name,
    l.email_domain,
    l.email_hash,
    l.role,
    l.status,
    l.signup_date,
    l.signup_cohort,
    COALESCE(h.hub_count, 0) AS hub_count,
    COALESCE(h.self_study_hub_count, 0) AS self_study_hub_count,
    GREATEST(0, COALESCE(h.hub_count, 0) - COALESCE(h.self_study_hub_count, 0)) AS exam_hub_count,
    COALESCE(t.total_tasks, 0) AS total_tasks,
    COALESCE(t.done_tasks, 0) AS done_tasks,
    COALESCE(t.total_hours, 0.0) AS total_hours,
    COALESCE(t.done_hours, 0.0) AS done_hours,
    ROUND(
      CASE
        WHEN COALESCE(t.total_hours, 0.0) > 0
          THEN (COALESCE(t.done_hours, 0.0) / t.total_hours) * 100.0
        ELSE NULL
      END,
      1
    ) AS completion_pct,
    COALESCE(e.event_count, 0) AS event_count,
    COALESCE(q.quiz_answered_count, 0) AS quiz_answered_count,
    COALESCE(q.quiz_mock_attempts, 0) AS quiz_mock_attempts,
    GREATEST(l.created_at, h.last_hub_at, e.last_event_at, q.last_quiz_at) AS last_active_at,
    GREATEST(
      0,
      DATE_DIFF(
        'day',
        CAST(GREATEST(l.created_at, h.last_hub_at, e.last_event_at, q.last_quiz_at) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE),
        CAST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') AS DATE)
      )
    ) AS days_since_active,
    GREATEST(
      0,
      DATE_DIFF(
        'day',
        l.signup_date,
        CAST((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') AS DATE)
      )
    ) AS account_age_days
  FROM {{ ref('slv_learners') }} l
  LEFT JOIN hub_agg h ON h.user_id = l.user_id
  LEFT JOIN task_agg t ON t.user_id = l.user_id
  LEFT JOIN event_agg e ON e.user_id = l.user_id
  LEFT JOIN quiz_agg q ON q.user_id = l.user_id
),
scored AS (
  SELECT
    *,
    NTILE(5) OVER (ORDER BY days_since_active DESC, user_id) AS r_score,
    NTILE(5) OVER (ORDER BY (event_count + done_tasks), user_id) AS f_score,
    NTILE(5) OVER (ORDER BY (done_hours + quiz_mock_attempts * 2.0), user_id) AS m_score
  FROM base
)
SELECT
  user_id,
  username,
  display_name,
  email_domain,
  email_hash,
  role,
  status,
  signup_date,
  signup_cohort,
  hub_count,
  self_study_hub_count,
  exam_hub_count,
  total_tasks,
  done_tasks,
  total_hours,
  done_hours,
  completion_pct,
  event_count,
  quiz_answered_count,
  quiz_mock_attempts,
  last_active_at,
  days_since_active,
  r_score,
  f_score,
  m_score,
  CASE
    WHEN account_age_days <= 7 AND done_hours = 0 THEN 'Mới bắt đầu'
    WHEN f_score >= 4 AND r_score >= 4 AND (done_hours > 0 OR event_count >= 3) THEN 'Siêu chăm chỉ'
    WHEN f_score >= 4 AND r_score <= 2 THEN 'Nguy cơ bỏ học'
    WHEN f_score >= 3 AND r_score >= 3 THEN 'Trung thành'
    WHEN r_score <= 2 AND days_since_active >= 14 THEN 'Ngủ đông'
    ELSE 'Học thưa'
  END AS segment
FROM scored
ORDER BY done_hours DESC, event_count DESC, user_id
