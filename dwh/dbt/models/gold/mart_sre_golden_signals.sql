SELECT
  service,
  route,
  COUNT(*) AS requests,
  COUNT(*) FILTER (WHERE is_error) AS errors,
  ROUND(
    CASE
      WHEN COUNT(*) > 0
        THEN ((COUNT(*) - COUNT(*) FILTER (WHERE is_error)) * 100.0) / COUNT(*)
      ELSE 100.0
    END,
    3
  ) AS availability_pct,
  ROUND(
    CASE
      WHEN COUNT(*) > 0
        THEN (COUNT(*) FILTER (WHERE is_error) * 100.0) / COUNT(*)
      ELSE 0.0
    END,
    3
  ) AS error_rate_pct,
  CAST(ROUND(QUANTILE_CONT(latency_ms, 0.50)) AS BIGINT) AS p50_latency_ms,
  CAST(ROUND(QUANTILE_CONT(latency_ms, 0.95)) AS BIGINT) AS p95_latency_ms,
  CAST(ROUND(QUANTILE_CONT(latency_ms, 0.99)) AS BIGINT) AS p99_latency_ms,
  MAX(created_at) AS last_sampled_at
FROM {{ ref('slv_sre_requests') }}
WHERE request_date >= CAST((CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS DATE) - INTERVAL 30 DAY
GROUP BY service, route
ORDER BY requests DESC, route
