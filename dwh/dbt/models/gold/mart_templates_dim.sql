WITH base AS (
  SELECT
    TRIM(id) AS template_id,
    TRIM(slug) AS slug,
    NULLIF(TRIM(author_id), '') AS author_id,
    TRIM(COALESCE(author_name, '')) AS author_name,
    TRIM(COALESCE(title, '')) AS title,
    COALESCE(NULLIF(TRIM(LOWER(category)), ''), 'general') AS category,
    COALESCE(NULLIF(TRIM(difficulty), ''), 'Intermediate') AS difficulty,
    GREATEST(0.0, COALESCE(total_hours, 0.0)) AS total_hours,
    GREATEST(0, COALESCE(exam_count, 0)) AS exam_count,
    COALESCE(NULLIF(TRIM(LOWER(status)), ''), 'draft') AS status,
    COALESCE(is_featured, FALSE) AS is_featured,
    COALESCE(is_official, FALSE) AS is_official,
    GREATEST(0, COALESCE(clone_count, 0)) AS clone_count,
    payload,
    created_at,
    CAST(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE) AS created_date,
    updated_at,
    _loaded_at
  FROM {{ source('bronze', 'brz_templates') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
exam_flags AS (
  SELECT
    b.template_id,
    CASE
      WHEN b.payload IS NOT NULL
        AND JSON_VALID(b.payload)
        AND JSON_TYPE(b.payload, '$.exams') = 'ARRAY'
        AND JSON_ARRAY_LENGTH(b.payload, '$.exams') > 0
      THEN (
        SELECT COUNT(*) = COUNT(*) FILTER (
          WHERE UPPER(COALESCE(json_extract_string(elem.value, '$.code'), '')) = 'GOAL'
        )
        FROM json_each(b.payload, '$.exams') AS elem
      )
      ELSE FALSE
    END AS all_goal_exams
  FROM base b
)
SELECT
  b.template_id,
  b.slug,
  b.author_id,
  b.author_name,
  b.title,
  b.category,
  b.difficulty,
  CASE WHEN ef.all_goal_exams THEN 'self_study' ELSE 'exam_prep' END AS plan_mode,
  b.total_hours,
  b.exam_count,
  b.status,
  b.is_featured,
  b.is_official,
  b.clone_count,
  b.created_at,
  b.created_date,
  b.updated_at
FROM base b
LEFT JOIN exam_flags ef ON ef.template_id = b.template_id
