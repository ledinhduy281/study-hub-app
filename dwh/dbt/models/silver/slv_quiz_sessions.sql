WITH banks AS (
  SELECT
    TRIM(id) AS quiz_id,
    NULLIF(TRIM(owner_id), '') AS owner_id,
    NULLIF(TRIM(hub_id), '') AS hub_id,
    TRIM(COALESCE(title, 'Untitled Quiz')) AS title,
    NULLIF(TRIM(source_url), '') AS source_url,
    COALESCE(pass_threshold, 70) AS pass_threshold,
    COALESCE(is_public, FALSE) AS is_public,
    COALESCE(
      CASE
        WHEN questions IS NOT NULL AND JSON_VALID(questions)
          THEN CAST(JSON_ARRAY_LENGTH(questions) AS BIGINT)
        ELSE 0
      END,
      0
    ) AS question_count,
    CASE
      WHEN LOWER(COALESCE(description, '')) LIKE '%gemini%'
        OR LOWER(COALESCE(description, '')) LIKE '%byok%'
        OR LOWER(COALESCE(source_url, '')) LIKE '%ai%'
        THEN 'byok_ai'
      WHEN LOWER(COALESCE(source_url, '')) LIKE '%upload%'
        OR LOWER(COALESCE(description, '')) LIKE '%csv%'
        OR LOWER(COALESCE(description, '')) LIKE '%pdf%'
        OR LOWER(COALESCE(description, '')) LIKE '%docx%'
        THEN 'upload_file'
      WHEN LOWER(COALESCE(source_url, '')) LIKE '%certsafari%'
        OR LOWER(COALESCE(source_url, '')) LIKE '%examprepper%'
        THEN 'external_cert'
      ELSE 'template_or_manual'
    END AS source_type,
    created_at,
    _loaded_at
  FROM {{ source('bronze', 'brz_quiz_banks') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
progress AS (
  SELECT
    TRIM(id) AS progress_id,
    TRIM(quiz_id) AS quiz_id,
    TRIM(user_id) AS user_id,
    COALESCE(
      CASE
        WHEN exam_attempts IS NOT NULL AND JSON_VALID(exam_attempts)
          THEN CAST(JSON_ARRAY_LENGTH(exam_attempts) AS BIGINT)
        ELSE 0
      END,
      0
    ) AS attempt_count,
    COALESCE(
      CASE
        WHEN answers IS NOT NULL AND JSON_VALID(answers) AND JSON_TYPE(answers) = 'OBJECT'
          THEN CAST(JSON_ARRAY_LENGTH(JSON_KEYS(answers)) AS BIGINT)
        ELSE 0
      END,
      0
    ) AS answered_count,
    updated_at AS progress_updated_at
  FROM {{ source('bronze', 'brz_quiz_progress') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
),
hubs AS (
  SELECT
    TRIM(id) AS hub_id,
    COALESCE(NULLIF(TRIM(LOWER(category)), ''), 'general') AS category
  FROM {{ source('bronze', 'brz_study_hubs') }}
  WHERE id IS NOT NULL AND TRIM(id) != ''
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
)
SELECT
  b.quiz_id,
  b.title,
  b.owner_id,
  b.hub_id,
  COALESCE(h.category, 'general') AS category,
  b.source_type,
  b.pass_threshold,
  b.question_count,
  b.is_public,
  b.created_at,
  p.progress_id,
  p.user_id AS learner_id,
  COALESCE(p.attempt_count, 0) AS attempt_count,
  COALESCE(p.answered_count, 0) AS answered_count,
  p.progress_updated_at,
  b._loaded_at
FROM banks b
LEFT JOIN hubs h ON h.hub_id = b.hub_id
LEFT JOIN progress p ON p.quiz_id = b.quiz_id
