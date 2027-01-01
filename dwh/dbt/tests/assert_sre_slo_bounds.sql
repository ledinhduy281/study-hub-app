-- Singular test: SRE golden signals must obey valid SLO bounds.
SELECT
  service,
  route,
  availability_pct,
  p50_latency_ms,
  p95_latency_ms
FROM {{ ref('mart_sre_golden_signals') }}
WHERE availability_pct < 0.0
   OR availability_pct > 100.0
   OR p50_latency_ms < 0
   OR p95_latency_ms < p50_latency_ms
