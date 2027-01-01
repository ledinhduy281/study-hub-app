SELECT
  TRIM(id) AS event_id,
  TRIM(event_name) AS event_name,
  NULLIF(TRIM(user_id), '') AS user_id,
  NULLIF(TRIM(path), '') AS path,
  NULLIF(TRIM(hub_id), '') AS hub_id,
  NULLIF(TRIM(template_id), '') AS template_id,
  COALESCE(NULLIF(TRIM(LOWER(category)), ''), 'general') AS category,
  CASE
    WHEN metadata IS NOT NULL AND JSON_VALID(metadata)
      THEN NULLIF(TRIM(json_extract_string(metadata, '$.source')), '')
    ELSE NULL
  END AS source,
  CASE
    WHEN metadata IS NOT NULL AND JSON_VALID(metadata)
      THEN NULLIF(TRIM(json_extract_string(metadata, '$.slug')), '')
    ELSE NULL
  END AS slug,
  created_at,
  CAST(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE) AS event_date,
  _loaded_at
FROM {{ source('bronze', 'brz_app_events') }}
WHERE id IS NOT NULL AND TRIM(id) != ''
QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
