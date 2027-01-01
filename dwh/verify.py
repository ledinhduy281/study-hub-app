"""Verify Zero-Cost DuckDB reconciliation and Dual-Run KPI parity against GCP BigQuery."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import duckdb
import requests

BASE_DIR = Path(__file__).resolve().parent
DUCKDB_PATH = Path(os.environ.get("DUCKDB_PATH", str(BASE_DIR / "data" / "studyhub_dwh.duckdb")))


def check_local_reconciliation(duckdb_path: Path) -> tuple[bool, dict[str, float]]:
    con = duckdb.connect(str(duckdb_path), read_only=True)
    try:
        audit_rows = con.execute(
            "SELECT metric_name, bronze_value, silver_value, gold_value, diff_value, is_reconciled "
            "FROM gold.mart_reconciliation_audit ORDER BY metric_name"
        ).fetchall()
        print("\n=== Zero-Cost DWH Reconciliation Audit (Bronze <-> Silver <-> Gold) ===")
        all_ok = True
        for name, b_val, s_val, g_val, diff, ok in audit_rows:
            flag = "PASS" if ok else "FAIL"
            print(f"  [{flag}] {name:28s} bronze={b_val}  silver={s_val}  gold={g_val}  diff={diff}")
            if not ok:
                all_ok = False

        totals = con.execute(
            """
            SELECT
              (SELECT COUNT(*) FROM silver.slv_learners) AS total_users,
              (SELECT COUNT(*) FROM bronze.brz_study_hubs WHERE id IS NOT NULL) AS total_hubs,
              (SELECT COUNT(*) FROM gold.mart_templates_dim) AS total_templates,
              (SELECT COUNT(*) FROM silver.slv_study_activity) AS total_tasks,
              (SELECT COUNT(*) FILTER (WHERE is_done) FROM silver.slv_study_activity) AS done_tasks,
              (SELECT COALESCE(ROUND(SUM(hours), 1), 0) FROM silver.slv_study_activity) AS total_hours,
              (SELECT COALESCE(ROUND(SUM(completed_hours), 1), 0) FROM silver.slv_study_activity) AS done_hours,
              (SELECT COUNT(*) FROM silver.slv_app_events) AS total_events
            """
        )
        cols = [d[0] for d in totals.description]
        vals = totals.fetchone()
        return all_ok, {cols[i]: float(vals[i] or 0) for i in range(len(cols))}
    finally:
        con.close()


def check_gcp_parity(duck_totals: dict[str, float]) -> int:
    gcp_url = (os.environ.get("GCP_ADMIN_BACKEND_URL") or "").rstrip("/")
    secret = os.environ.get("ADMIN_INTERNAL_SECRET") or ""
    if not gcp_url or not secret:
        print("\n(GCP_ADMIN_BACKEND_URL not set — skipping BigQuery parity comparison.)")
        return 0

    try:
        resp = requests.get(
            f"{gcp_url}/v1/dashboard",
            headers={"X-Admin-Internal-Secret": secret},
            timeout=30,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        print(f"\nWARN: Could not reach GCP backend for parity check: {exc}")
        return 0

    if data.get("gcpDisabled"):
        print("\n(GCP backend is currently disabled — skipping BigQuery parity comparison.)")
        return 0

    gcp_totals = data.get("totals") or {}
    print("\n=== Dual-Run Parity Report (DuckDB vs GCP BigQuery) ===")
    print("  NOTE: Small diffs may occur if GCP's last 6h sync ran earlier than DuckDB.")
    for key, duck_val in duck_totals.items():
        gcp_val = float(gcp_totals.get(key) or 0)
        diff = round(duck_val - gcp_val, 2)
        status = "MATCH" if abs(diff) < 0.1 else "DRIFT"
        print(f"  [{status:5s}] {key:18s} duckdb={duck_val:<10g} bq={gcp_val:<10g} diff={diff:+g}")
    return 0


def main() -> int:
    if not DUCKDB_PATH.exists():
        print(f"ERROR: DuckDB file not found at {DUCKDB_PATH}", file=sys.stderr)
        return 1

    ok, duck_totals = check_local_reconciliation(DUCKDB_PATH)
    print("\nZero-Cost DuckDB Totals:")
    print(json.dumps(duck_totals, indent=2))
    if not ok:
        print("ERROR: Internal Bronze<->Silver<->Gold reconciliation failed!", file=sys.stderr)
        return 1

    return check_gcp_parity(duck_totals)


if __name__ == "__main__":
    raise SystemExit(main())
