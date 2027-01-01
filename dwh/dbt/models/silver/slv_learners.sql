SELECT
  TRIM(id) AS user_id,
  TRIM(username) AS username,
  COALESCE(NULLIF(TRIM(display_name), ''), TRIM(username), 'Learner') AS display_name,
  NULLIF(TRIM(LOWER(email_domain)), '') AS email_domain,
  NULLIF(TRIM(email_hash), '') AS email_hash,
  COALESCE(NULLIF(TRIM(LOWER(role)), ''), 'user') AS role,
  COALESCE(NULLIF(TRIM(LOWER(status)), ''), 'active') AS status,
  created_at,
  CAST(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS DATE) AS signup_date,
  STRFTIME(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', '%Y-%m') AS signup_cohort,
  _loaded_at
FROM {{ source('bronze', 'brz_profiles') }}
WHERE id IS NOT NULL AND TRIM(id) != ''
QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
