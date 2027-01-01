-- Singular security test: ensure zero raw PII columns or full email addresses exist in DWH.
SELECT
  table_schema,
  table_name,
  column_name
FROM information_schema.columns
WHERE table_schema IN ('bronze', 'silver', 'gold')
  AND LOWER(column_name) IN ('email', 'actor_email', 'password_hash')

UNION ALL

SELECT
  'silver' AS table_schema,
  'slv_learners' AS table_name,
  'email_domain_contains_at' AS column_name
FROM {{ ref('slv_learners') }}
WHERE email_domain LIKE '%@%'
LIMIT 1
