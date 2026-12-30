import { describe, expect, it } from "vitest";
import { validateReadOnlySql } from "@/lib/sql-guard";

describe("validateReadOnlySql", () => {
  it("allows SELECT, CTEs, window functions, and QUALIFY", () => {
    const q = `
      -- Leading comment
      WITH base AS (
        SELECT user_id, done_hours, ROW_NUMBER() OVER (ORDER BY done_hours DESC) AS rn
        FROM \`proj.studyhub_marts.mart_user_engagement\`
      )
      SELECT * FROM base QUALIFY rn <= 10;
    `;
    const res = validateReadOnlySql(q);
    expect(res.ok).toBe(true);
  });

  it("allows forbidden words inside string literals", () => {
    const q = `SELECT event_name FROM \`proj.studyhub_marts.fact_user_events\` WHERE path = '/delete-account'`;
    const res = validateReadOnlySql(q);
    expect(res.ok).toBe(true);
  });

  it("blocks DDL/DML and multi-statement queries", () => {
    expect(validateReadOnlySql("DROP TABLE studyhub_marts.dim_users").ok).toBe(false);
    expect(validateReadOnlySql("DELETE FROM studyhub_marts.dim_users WHERE 1=1").ok).toBe(false);
    expect(validateReadOnlySql("SELECT 1; DROP TABLE foo").ok).toBe(false);
    expect(validateReadOnlySql("CREATE TABLE x AS SELECT 1").ok).toBe(false);
    expect(validateReadOnlySql("INSERT INTO x VALUES (1)").ok).toBe(false);
    expect(validateReadOnlySql("   ").ok).toBe(false);
  });
});
