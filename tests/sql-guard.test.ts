import { describe, expect, it } from "vitest";
import { validateReadOnlySql } from "@/lib/sql-guard";

describe("validateReadOnlySql", () => {
  it("allows valid SELECT and WITH CTE queries including QUALIFY", () => {
    const res = validateReadOnlySql(
      "WITH x AS (SELECT * FROM gold.mart_daily_kpis) SELECT * FROM x QUALIFY ROW_NUMBER() OVER () = 1;"
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.sanitized.endsWith(";")).toBe(false);
    }
  });

  it("blocks DDL/DML and stacked statements", () => {
    expect(validateReadOnlySql("DROP TABLE gold.mart_daily_kpis").ok).toBe(false);
    expect(validateReadOnlySql("DELETE FROM bronze.brz_profiles").ok).toBe(false);
    expect(validateReadOnlySql("SELECT 1; SELECT 2").ok).toBe(false);
  });

  it("blocks DuckDB external file/IO and admin commands", () => {
    expect(validateReadOnlySql("SELECT * FROM read_csv_auto('/etc/passwd')").ok).toBe(false);
    expect(validateReadOnlySql("SELECT * FROM read_parquet('s3://bucket/a.parquet')").ok).toBe(false);
    expect(validateReadOnlySql("PRAGMA database_list").ok).toBe(false);
    expect(validateReadOnlySql("ATTACH '/tmp/other.db' AS other").ok).toBe(false);
    expect(validateReadOnlySql("COPY gold.mart_daily_kpis TO '/tmp/out.csv'").ok).toBe(false);
    expect(validateReadOnlySql("INSTALL httpfs").ok).toBe(false);
  });

  it("ignores forbidden words inside string literals or comments", () => {
    const res = validateReadOnlySql(
      "SELECT 'delete' AS action_word -- DROP TABLE fake\nFROM gold.mart_reconciliation_audit"
    );
    expect(res.ok).toBe(true);
  });
});
