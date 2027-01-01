SELECT
  source_type,
  category,
  COUNT(DISTINCT quiz_id) AS quiz_count,
  COALESCE(SUM(question_count), 0) AS total_questions,
  COALESCE(SUM(attempt_count), 0) AS attempt_count,
  COALESCE(SUM(answered_count), 0) AS answered_count,
  COUNT(DISTINCT learner_id) FILTER (WHERE learner_id IS NOT NULL) AS learners_attempted
FROM {{ ref('slv_quiz_sessions') }}
GROUP BY source_type, category
ORDER BY quiz_count DESC, attempt_count DESC, source_type, category
