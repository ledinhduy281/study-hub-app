-- Central Silver One Big Table (OBT):
-- Combines schedule tasks + schedule days + study hubs + exams + learners
-- so Gold marts avoid repeated multi-way joins and guarantee single-source reconciliation.

WITH hubs AS (
  SELECT
    TRIM(id) AS hub_id,
    TRIM(owner_id) AS owner_id,
    TRIM(slug) AS slug,
    TRIM(title) AS title,
    COALESCE(NULLIF(TRIM(LOWER(category)), ''), 'general') AS category,
    COALESCE(is_public, FALSE) AS is_public,
    start_date,
    created_at AS hub_created_at,
    CAST(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE) AS hub_created_date,
    updated_at AS hub_updated_at
  FROM {{ source('bronze', 'brz_study_hubs') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
exams_clean AS (
  SELECT
    TRIM(id) AS exam_id,
    TRIM(hub_id) AS hub_id,
    UPPER(TRIM(COALESCE(code, ''))) AS exam_code,
    TRIM(COALESCE(name, '')) AS exam_name,
    exam_date,
    COALESCE(NULLIF(TRIM(LOWER(mode)), ''), 'online') AS exam_mode,
    NULLIF(TRIM(LOWER(result)), '') AS exam_result,
    (UPPER(TRIM(COALESCE(code, ''))) = 'GOAL') AS is_self_study_goal
  FROM {{ source('bronze', 'brz_exams') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
hub_mode AS (
  SELECT
    hub_id,
    COUNT(*) AS exam_count,
    COUNT(*) FILTER (WHERE is_self_study_goal) AS goal_count,
    CASE
      WHEN COUNT(*) > 0 AND COUNT(*) FILTER (WHERE is_self_study_goal) = COUNT(*) THEN 'self_study'
      ELSE 'exam_prep'
    END AS plan_mode
  FROM exams_clean
  GROUP BY hub_id
),
days AS (
  SELECT
    TRIM(id) AS day_id,
    TRIM(hub_id) AS hub_id,
    date AS task_date,
    COALESCE(NULLIF(TRIM(LOWER(day_type)), ''), 'study') AS day_type
  FROM {{ source('bronze', 'brz_schedule_days') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
tasks AS (
  SELECT
    TRIM(id) AS task_id,
    TRIM(day_id) AS day_id,
    TRIM(hub_id) AS hub_id,
    NULLIF(TRIM(exam_id), '') AS exam_id,
    TRIM(COALESCE(title, '')) AS task_title,
    GREATEST(0.0, COALESCE(hours, 0.0)) AS hours,
    COALESCE(is_done, FALSE) AS is_done,
    COALESCE(position, 0) AS position,
    _loaded_at
  FROM {{ source('bronze', 'brz_schedule_tasks') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
)
SELECT
  t.task_id,
  t.hub_id,
  t.day_id,
  t.exam_id,
  h.owner_id,
  l.display_name AS learner_name,
  l.role AS learner_role,
  h.slug AS hub_slug,
  h.title AS hub_title,
  h.category,
  COALESCE(hm.plan_mode, 'exam_prep') AS plan_mode,
  h.is_public,
  h.hub_created_at,
  h.hub_created_date,
  h.hub_updated_at,
  e.exam_code,
  e.exam_name,
  e.exam_date,
  e.exam_result,
  d.task_date,
  d.day_type,
  t.task_title,
  t.hours,
  CASE WHEN t.is_done THEN t.hours ELSE 0.0 END AS completed_hours,
  t.is_done,
  t.position,
  t._loaded_at
FROM tasks t
LEFT JOIN days d ON d.day_id = t.day_id
LEFT JOIN hubs h ON h.hub_id = t.hub_id
LEFT JOIN hub_mode hm ON hm.hub_id = t.hub_id
LEFT JOIN exams_clean e ON e.exam_id = t.exam_id
LEFT JOIN {{ ref('slv_learners') }} l ON l.user_id = h.owner_id
