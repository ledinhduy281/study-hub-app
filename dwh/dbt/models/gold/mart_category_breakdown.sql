WITH categories AS (
  SELECT cat AS category
  FROM (
    VALUES
      ('medicine'),
      ('data-ai'),
      ('cloud'),
      ('language'),
      ('software'),
      ('business'),
      ('academic'),
      ('general')
  ) AS t(cat)
),
hub_meta AS (
  SELECT
    TRIM(h.id) AS hub_id,
    COALESCE(NULLIF(TRIM(LOWER(h.category)), ''), 'general') AS category,
    CASE
      WHEN COUNT(e.id) > 0
        AND COUNT(e.id) FILTER (WHERE UPPER(TRIM(COALESCE(e.code, ''))) = 'GOAL') = COUNT(e.id)
      THEN 'self_study'
      ELSE 'exam_prep'
    END AS plan_mode
  FROM {{ source('bronze', 'brz_study_hubs') }} h
  LEFT JOIN {{ source('bronze', 'brz_exams') }} e ON e.hub_id = h.id
  WHERE h.id IS NOT NULL AND TRIM(h.id) != ''
  GROUP BY h.id, h.category
),
hub_counts AS (
  SELECT
    category,
    COUNT(*) AS hub_count,
    COUNT(*) FILTER (WHERE plan_mode = 'self_study') AS self_study_count,
    COUNT(*) FILTER (WHERE plan_mode = 'exam_prep') AS exam_prep_count
  FROM hub_meta
  GROUP BY category
),
task_cat AS (
  SELECT
    category,
    COUNT(*) AS total_tasks,
    COUNT(*) FILTER (WHERE is_done) AS done_tasks,
    ROUND(SUM(hours), 2) AS total_hours,
    ROUND(SUM(completed_hours), 2) AS done_hours
  FROM {{ ref('slv_study_activity') }}
  GROUP BY category
),
tpl_cat AS (
  SELECT
    category,
    COUNT(*) AS template_count,
    COUNT(*) FILTER (WHERE status = 'published') AS published_template_count,
    COALESCE(SUM(clone_count), 0) AS template_uses
  FROM {{ ref('mart_templates_dim') }}
  GROUP BY category
),
merged AS (
  SELECT
    c.category,
    COALESCE(hc.hub_count, 0) AS hub_count,
    COALESCE(hc.self_study_count, 0) AS self_study_count,
    COALESCE(hc.exam_prep_count, 0) AS exam_prep_count,
    COALESCE(t.template_count, 0) AS template_count,
    COALESCE(t.published_template_count, 0) AS published_template_count,
    COALESCE(t.template_uses, 0) AS template_uses,
    COALESCE(tc.total_tasks, 0) AS total_tasks,
    COALESCE(tc.done_tasks, 0) AS done_tasks,
    COALESCE(tc.total_hours, 0.0) AS total_hours,
    COALESCE(tc.done_hours, 0.0) AS done_hours,
    ROUND(
      CASE
        WHEN COALESCE(tc.total_hours, 0.0) > 0
          THEN (COALESCE(tc.done_hours, 0.0) / tc.total_hours) * 100.0
        ELSE NULL
      END,
      1
    ) AS completion_pct,
    -- Composite score for Pareto ABC ranking (study hours + template adoption)
    (COALESCE(tc.total_hours, 0.0) + COALESCE(t.template_uses, 0) * 5.0 + COALESCE(t.template_count, 0) * 2.0) AS pareto_score
  FROM categories c
  LEFT JOIN hub_counts hc ON hc.category = c.category
  LEFT JOIN task_cat tc ON tc.category = c.category
  LEFT JOIN tpl_cat t ON t.category = c.category
),
ranked AS (
  SELECT
    *,
    SUM(pareto_score) OVER () AS total_score,
    SUM(pareto_score) OVER (ORDER BY pareto_score DESC, category ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_score
  FROM merged
)
SELECT
  category,
  hub_count,
  self_study_count,
  exam_prep_count,
  template_count,
  published_template_count,
  template_uses,
  total_tasks,
  done_tasks,
  total_hours,
  done_hours,
  completion_pct,
  CASE
    WHEN total_score <= 0 THEN 'C'
    WHEN (cum_score - pareto_score) / total_score < 0.70 THEN 'A'
    WHEN (cum_score - pareto_score) / total_score < 0.90 THEN 'B'
    ELSE 'C'
  END AS abc_class
FROM ranked
ORDER BY template_count DESC, hub_count DESC, category
