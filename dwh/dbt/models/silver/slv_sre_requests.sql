SELECT
  TRIM(id) AS metric_id,
  COALESCE(NULLIF(TRIM(LOWER(service)), ''), 'vercel-app') AS service,
  COALESCE(NULLIF(TRIM(route), ''), '/') AS route,
  COALESCE(NULLIF(TRIM(UPPER(method)), ''), 'GET') AS method,
  COALESCE(status_code, 0) AS status_code,
  CASE
    WHEN COALESCE(status_code, 0) BETWEEN 200 AND 299 THEN '2xx'
    WHEN COALESCE(status_code, 0) BETWEEN 300 AND 399 THEN '3xx'
    WHEN COALESCE(status_code, 0) BETWEEN 400 AND 499 THEN '4xx'
    WHEN COALESCE(status_code, 0) >= 500 THEN '5xx'
    ELSE 'other'
  END AS status_class,
  GREATEST(0, COALESCE(latency_ms, 0)) AS latency_ms,
  COALESCE(is_error, COALESCE(status_code, 0) >= 500) AS is_error,
  COALESCE(NULLIF(TRIM(LOWER(source)), ''), 'probe') AS source,
  created_at,
  CAST(created_at AT TIME ZONE 'UTC' AS DATE) AS request_date,
  DATE_TRUNC('hour', created_at AT TIME ZONE 'UTC') AS request_hour,
  _loaded_at
FROM {{ source('bronze', 'brz_sre_http_metrics') }}
WHERE id IS NOT NULL AND TRIM(id) != ''
QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY _loaded_at DESC) = 1
