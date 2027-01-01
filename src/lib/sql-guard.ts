export const ALLOWED_START_RE = /^\s*(SELECT|WITH)\b/i;
export const FORBIDDEN_KW_RE =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|MERGE|GRANT|REVOKE|CALL|EXPORT|LOAD|BEGIN|COMMIT|ROLLBACK|EXECUTE|SCRIPT|PRAGMA|ATTACH|DETACH|COPY|SET|INSTALL|READ_CSV|READ_CSV_AUTO|READ_PARQUET|READ_JSON|READ_JSON_AUTO|READ_TEXT|READ_BLOB|GLOB|ST_READ|HTTPFS)\b/i;

export function stripSqlCommentsAndStrings(sql: string): string {
  const pattern = /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|''|[^'\\])*'|"(?:\\.|""|[^"\\])*")/g;
  return sql.replace(pattern, " ");
}

export function validateReadOnlySql(
  sql: string
): { ok: true; sanitized: string } | { ok: false; error: string } {
  const raw = (sql || "").trim();
  if (!raw) return { ok: false, error: "Câu truy vấn SQL đang trống." };

  const cleaned = stripSqlCommentsAndStrings(raw).trim();
  if (!cleaned) return { ok: false, error: "Câu truy vấn SQL đang trống." };

  const withoutTrailing = cleaned.replace(/;+$/, "").trim();
  if (withoutTrailing.includes(";")) {
    return { ok: false, error: "Chỉ cho phép 1 câu truy vấn SELECT / WITH duy nhất." };
  }
  if (!ALLOWED_START_RE.test(withoutTrailing)) {
    return { ok: false, error: "Chỉ hỗ trợ truy vấn đọc (SELECT hoặc WITH CTE)." };
  }
  const bad = FORBIDDEN_KW_RE.exec(withoutTrailing);
  if (bad) {
    return {
      ok: false,
      error: `Không cho phép từ khoá thay đổi dữ liệu hoặc I/O ngoài: ${bad[1].toUpperCase()}.`,
    };
  }
  return { ok: true, sanitized: raw.replace(/;\s*$/, "") };
}

export interface SqlPreset {
  id: string;
  label: string;
  description: string;
  sql: string;
}

export const ADVANCED_SQL_PRESETS: SqlPreset[] = [
  {
    id: "kpi-rolling",
    label: "KPI Rolling 7d (Window)",
    description: "Xu hướng sự kiện & giờ học kèm trung bình trượt 7 ngày và tổng tích luỹ.",
    sql: `WITH recent AS (
  SELECT
    metric_date,
    new_users,
    total_events,
    planned_hours,
    completed_hours,
    rolling_7d_events
  FROM \`erudite-skill-273102.studyhub_marts.mart_daily_kpis\`
)
SELECT
  metric_date,
  new_users,
  total_events,
  planned_hours,
  completed_hours,
  rolling_7d_events,
  SUM(completed_hours) OVER (ORDER BY metric_date) AS cum_completed_hours
FROM recent
ORDER BY metric_date DESC
LIMIT 30`,
  },
  {
    id: "cat-mode-rank",
    label: "Category Ranking (CTE + RANK)",
    description: "Xếp hạng 8 danh mục theo số template, lộ trình và tỉ lệ hoàn thành.",
    sql: `WITH cat_stats AS (
  SELECT
    category,
    template_count,
    hub_count,
    self_study_count,
    exam_prep_count,
    template_uses,
    total_hours,
    done_hours,
    completion_pct
  FROM \`erudite-skill-273102.studyhub_marts.mart_category_breakdown\`
)
SELECT
  DENSE_RANK() OVER (ORDER BY template_count DESC, hub_count DESC) AS rank_pos,
  *
FROM cat_stats
ORDER BY rank_pos, category`,
  },
  {
    id: "user-engagement-qualify",
    label: "Top Learners (QUALIFY)",
    description: "Lọc top người dùng hoạt động mạnh nhất theo nhóm vai trò bằng QUALIFY.",
    sql: `SELECT
  role,
  display_name,
  email,
  hub_count,
  self_study_hub_count,
  exam_hub_count,
  done_hours,
  completion_pct,
  event_count,
  days_since_active
FROM \`erudite-skill-273102.studyhub_marts.mart_user_engagement\`
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY role
  ORDER BY done_hours DESC, event_count DESC
) <= 10`,
  },
  {
    id: "template-mode-share",
    label: "Self-Study vs Exam Share",
    description: "So sánh tỷ trọng template Tự học và Ôn thi chứng chỉ.",
    sql: `SELECT
  plan_mode,
  status,
  COUNT(*) AS templates,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 1) AS share_pct,
  SUM(total_hours) AS total_catalog_hours,
  SUM(clone_count) AS total_uses
FROM \`erudite-skill-273102.studyhub_marts.dim_templates\`
GROUP BY plan_mode, status
ORDER BY templates DESC`,
  },
  {
    id: "warehouse-health",
    label: "Medallion Row Counts",
    description: "Kiểm tra số dòng và độ mới của từng bảng Bronze/Silver/Gold.",
    sql: `SELECT
  layer,
  table_name,
  row_count,
  last_updated_at
FROM \`erudite-skill-273102.studyhub_marts.mart_pipeline_health\`
ORDER BY layer, table_name`,
  },
];

export const DUCKDB_SQL_PRESETS: SqlPreset[] = [
  {
    id: "duck-kpi-rolling",
    label: "KPI Rolling 7d + is_complete",
    description: "Xu hướng giờ học, cờ ngày hoàn chỉnh và tổng tích luỹ (DuckDB native Window).",
    sql: `WITH recent AS (
  SELECT
    metric_date,
    is_complete,
    new_users,
    total_events,
    planned_hours,
    completed_hours,
    rolling_7d_events
  FROM gold.mart_daily_kpis
)
SELECT
  metric_date,
  is_complete,
  new_users,
  total_events,
  planned_hours,
  completed_hours,
  rolling_7d_events,
  ROUND(SUM(completed_hours) OVER (ORDER BY metric_date), 1) AS cum_completed_hours
FROM recent
ORDER BY metric_date DESC
LIMIT 30`,
  },
  {
    id: "duck-abc-pareto",
    label: "Category ABC Pareto",
    description: "Phân hạng Pareto A/B/C trên 8 danh mục học tập.",
    sql: `SELECT
  abc_class,
  category,
  template_count,
  hub_count,
  template_uses,
  total_hours,
  done_hours,
  completion_pct
FROM gold.mart_category_breakdown
ORDER BY abc_class, total_hours DESC, template_count DESC`,
  },
  {
    id: "duck-rfm-qualify",
    label: "Learner RFM (QUALIFY)",
    description: "Phân khúc học viên bằng RFM NTILE(5) và QUALIFY (không chứa email gốc).",
    sql: `SELECT
  segment,
  role,
  display_name,
  email_domain,
  r_score,
  f_score,
  m_score,
  done_hours,
  event_count,
  days_since_active
FROM gold.mart_learner_segments
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY segment
  ORDER BY done_hours DESC, event_count DESC
) <= 5
ORDER BY segment, done_hours DESC`,
  },
  {
    id: "duck-cohort",
    label: "Cohort Retention Matrix",
    description: "Tỷ lệ học viên quay lại theo từng tuần khởi tạo.",
    sql: `SELECT
  cohort_label,
  period_label,
  cohort_size,
  active_learners,
  ROUND(retention_rate * 100.0, 1) AS retention_pct
FROM gold.mart_cohort_retention
ORDER BY cohort_week DESC, weeks_since ASC`,
  },
  {
    id: "duck-reconcile",
    label: "Reconciliation Audit",
    description: "Đối soát số lượng giữa 3 tầng Bronze ↔ Silver ↔ Gold.",
    sql: `SELECT
  metric_name,
  bronze_value,
  silver_value,
  gold_value,
  diff_value,
  is_reconciled
FROM gold.mart_reconciliation_audit
ORDER BY metric_name`,
  },
];
