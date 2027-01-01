"""Publish Zero-Cost DWH artifacts to Supabase private app_auth.dwh_artifacts store:
1. dashboard_snapshot (JSONB) — full /v1/dashboard payload + Cohort, RFM, Quiz Mastery, Reconciliation
2. sql_schema (JSONB) — gold/silver/bronze schema explorer metadata
3. dbt_lineage (JSONB) — compiled dbt manifest & test summary
4. duckdb_latest (gzipped DuckDB binary split into <=650 KB base64 chunks, committed atomically)
5. archive_<table>_<YYYY-MM> (cold archive parquet files >90d, if any)
"""

from __future__ import annotations

import base64
import datetime as dt
import gzip
import hashlib
import json
import os
import sys
from pathlib import Path
from typing import Any

import duckdb
import requests

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
ARCHIVE_DIR = DATA_DIR / "archive"
DUCKDB_PATH = Path(os.environ.get("DUCKDB_PATH", str(DATA_DIR / "studyhub_dwh.duckdb")))
DBT_TARGET_DIR = BASE_DIR / "dbt" / "target"

# Raw bytes per chunk before base64 (~450 KB raw -> ~600 KB base64, safely below PostgREST/Postgres 2 MB cap)
RAW_CHUNK_BYTES = 450 * 1024


def serialize_value(val: Any) -> Any:
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, (dt.datetime, dt.date)):
        return val.isoformat()
    if isinstance(val, (bytes, bytearray)):
        return base64.b64encode(val).decode("ascii")
    return str(val)


def query_rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[dict[str, Any]]:
    rel = con.execute(sql)
    cols = [desc[0] for desc in rel.description]
    return [{cols[i]: serialize_value(row[i]) for i in range(len(cols))} for row in rel.fetchall()]


def split_base64_chunks(raw_bytes: bytes, chunk_size: int = RAW_CHUNK_BYTES) -> list[str]:
    if not raw_bytes:
        return []
    return [
        base64.b64encode(raw_bytes[i : i + chunk_size]).decode("ascii")
        for i in range(0, len(raw_bytes), chunk_size)
    ]


def build_dbt_lineage_summary(target_dir: Path = DBT_TARGET_DIR) -> dict[str, Any]:
    manifest_path = target_dir / "manifest.json"
    build_results_path = target_dir / "build_results.json"
    results_path = build_results_path if build_results_path.exists() else (target_dir / "run_results.json")
    summary: dict[str, Any] = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "models": [],
        "sources": [],
        "tests_passed": 0,
        "tests_failed": 0,
        "total_tests": 0,
    }
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for node_id, node in (manifest.get("nodes") or {}).items():
            if node.get("resource_type") == "model":
                summary["models"].append(
                    {
                        "id": node_id,
                        "name": node.get("name"),
                        "schema": node.get("schema"),
                        "description": node.get("description") or "",
                        "depends_on": (node.get("depends_on") or {}).get("nodes") or [],
                        "materialized": (node.get("config") or {}).get("materialized") or "view",
                    }
                )
        for src_id, src in (manifest.get("sources") or {}).items():
            summary["sources"].append(
                {
                    "id": src_id,
                    "name": src.get("name"),
                    "schema": src.get("schema"),
                    "description": src.get("description") or "",
                }
            )
    if results_path.exists():
        rr = json.loads(results_path.read_text(encoding="utf-8"))
        results = rr.get("results") or []
        for r in results:
            uid = r.get("unique_id") or ""
            if uid.startswith("test."):
                summary["total_tests"] += 1
                if r.get("status") == "pass":
                    summary["tests_passed"] += 1
                elif r.get("status") in ("fail", "error"):
                    summary["tests_failed"] += 1
    return summary


def build_artifacts(duckdb_path: Path = DUCKDB_PATH) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    con = duckdb.connect(str(duckdb_path), read_only=True)
    try:
        daily_kpis = query_rows(
            con,
            "SELECT * FROM gold.mart_daily_kpis ORDER BY metric_date ASC LIMIT 90",
        )
        categories = query_rows(
            con,
            "SELECT * FROM gold.mart_category_breakdown ORDER BY template_count DESC, hub_count DESC",
        )
        learner_segments = query_rows(
            con,
            "SELECT * FROM gold.mart_learner_segments ORDER BY done_hours DESC, event_count DESC LIMIT 100",
        )
        cohort_retention = query_rows(
            con,
            "SELECT * FROM gold.mart_cohort_retention ORDER BY cohort_week DESC, weeks_since ASC LIMIT 200",
        )
        quiz_mastery = query_rows(
            con,
            "SELECT * FROM gold.mart_quiz_mastery ORDER BY quiz_count DESC, attempt_count DESC",
        )
        reconciliation_audit = query_rows(
            con,
            "SELECT * FROM gold.mart_reconciliation_audit ORDER BY metric_name",
        )
        sre_signals = query_rows(
            con,
            "SELECT * FROM gold.mart_sre_golden_signals ORDER BY requests DESC, route LIMIT 50",
        )
        pipeline_health = query_rows(
            con,
            "SELECT * FROM gold.mart_pipeline_health ORDER BY layer, table_name",
        )
        plan_modes = query_rows(
            con,
            """
            SELECT plan_mode, COUNT(DISTINCT hub_id) AS count,
                   ROUND(SUM(hours), 1) AS total_hours
            FROM silver.slv_study_activity
            GROUP BY plan_mode
            ORDER BY count DESC
            """,
        )
        template_modes = query_rows(
            con,
            """
            SELECT plan_mode, COUNT(*) AS count, COALESCE(SUM(clone_count), 0) AS uses
            FROM gold.mart_templates_dim
            GROUP BY plan_mode
            ORDER BY count DESC
            """,
        )
        recent_events = query_rows(
            con,
            """
            SELECT event_id, event_name, user_id, path, category, source, slug, created_at
            FROM silver.slv_app_events
            ORDER BY created_at DESC
            LIMIT 30
            """,
        )
        event_breakdown = query_rows(
            con,
            """
            SELECT event_name, COUNT(*) AS count
            FROM silver.slv_app_events
            GROUP BY event_name
            ORDER BY count DESC
            LIMIT 12
            """,
        )
        totals_rows = query_rows(
            con,
            """
            SELECT
              (SELECT COUNT(*) FROM silver.slv_learners) AS total_users,
              (SELECT COUNT(*) FROM bronze.brz_study_hubs WHERE id IS NOT NULL) AS total_hubs,
              (SELECT COUNT(*) FROM gold.mart_templates_dim) AS total_templates,
              (SELECT COALESCE(SUM(clone_count), 0) FROM gold.mart_templates_dim) AS total_template_uses,
              (SELECT COUNT(*) FROM silver.slv_study_activity) AS total_tasks,
              (SELECT COUNT(*) FILTER (WHERE is_done) FROM silver.slv_study_activity) AS done_tasks,
              (SELECT COALESCE(ROUND(SUM(hours), 1), 0) FROM silver.slv_study_activity) AS total_hours,
              (SELECT COALESCE(ROUND(SUM(completed_hours), 1), 0) FROM silver.slv_study_activity) AS done_hours,
              (SELECT COUNT(*) FROM silver.slv_app_events) AS total_events
            """,
        )

        # Schema Explorer across gold, silver, bronze
        datasets_out: list[dict[str, Any]] = []
        for schema_name in ("gold", "silver", "bronze"):
            cols = query_rows(
                con,
                f"""
                SELECT table_name, column_name, data_type, ordinal_position
                FROM information_schema.columns
                WHERE table_schema = '{schema_name}'
                ORDER BY table_name, ordinal_position
                """,
            )
            by_table: dict[str, list[dict[str, str]]] = {}
            for r in cols:
                by_table.setdefault(r["table_name"], []).append(
                    {"name": r["column_name"], "type": r["data_type"]}
                )
            datasets_out.append(
                {
                    "dataset": schema_name,
                    "tables": [{"name": t, "columns": c} for t, c in by_table.items()],
                }
            )
    finally:
        con.close()

    dbt_lineage = build_dbt_lineage_summary()
    published_at = dt.datetime.now(dt.timezone.utc).isoformat()

    dashboard_snapshot = {
        "provider": "zero_cost",
        "engine": "duckdb+dbt",
        "publishedAt": published_at,
        "gcpDisabled": False,
        "totals": totals_rows[0] if totals_rows else {},
        "dailyKpis": daily_kpis,
        "categories": categories,
        "planModes": plan_modes,
        "templateModes": template_modes,
        "users": learner_segments[:50],
        "learnerSegments": learner_segments,
        "cohortRetention": cohort_retention,
        "quizMastery": quiz_mastery,
        "reconciliationAudit": reconciliation_audit,
        "sreSignals": sre_signals,
        "pipelineHealth": pipeline_health,
        "recentEvents": recent_events,
        "eventBreakdown": event_breakdown,
        "dbtLineageSummary": {
            "modelCount": len(dbt_lineage["models"]),
            "sourceCount": len(dbt_lineage["sources"]),
            "testsPassed": dbt_lineage["tests_passed"],
            "testsFailed": dbt_lineage["tests_failed"],
            "totalTests": dbt_lineage["total_tests"],
        },
    }

    sql_schema = {
        "provider": "zero_cost",
        "project": "studyhub_dwh",
        "gcpDisabled": False,
        "publishedAt": published_at,
        "datasets": datasets_out,
    }
    return dashboard_snapshot, sql_schema, dbt_lineage


def sb_rpc(supabase_url: str, anon_key: str, fn_name: str, payload: dict[str, Any]) -> Any:
    url = f"{supabase_url.rstrip('/')}/rest/v1/rpc/{fn_name}"
    resp = requests.post(
        url,
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {anon_key}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=90,
    )
    resp.raise_for_status()
    return resp.json()


def upload_blob(
    supabase_url: str,
    anon_key: str,
    admin_secret: str,
    key: str,
    raw_bytes: bytes,
    content_type: str,
) -> dict[str, Any]:
    version_sha = hashlib.sha256(raw_bytes).hexdigest()[:16]
    chunks = split_base64_chunks(raw_bytes)
    for idx, b64_chunk in enumerate(chunks):
        sb_rpc(
            supabase_url,
            anon_key,
            "admin_dwh_put_blob_chunk",
            {
                "p_secret": admin_secret,
                "p_key": key,
                "p_version_sha": version_sha,
                "p_chunk_index": idx,
                "p_data_b64": b64_chunk,
            },
        )
    return sb_rpc(
        supabase_url,
        anon_key,
        "admin_dwh_commit_blob",
        {
            "p_secret": admin_secret,
            "p_key": key,
            "p_version_sha": version_sha,
            "p_content_type": content_type,
            "p_byte_size": len(raw_bytes),
            "p_chunk_count": len(chunks),
        },
    )


def main() -> int:
    supabase_url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    anon_key = os.environ.get("SUPABASE_ANON_KEY") or os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    admin_secret = os.environ.get("ADMIN_INTERNAL_SECRET")

    if not supabase_url or not anon_key or not admin_secret:
        print(
            "ERROR: SUPABASE_URL, SUPABASE_ANON_KEY, and ADMIN_INTERNAL_SECRET are required.",
            file=sys.stderr,
        )
        return 1
    if not DUCKDB_PATH.exists():
        print(f"ERROR: DuckDB file not found at {DUCKDB_PATH}", file=sys.stderr)
        return 1

    print(f"Building Zero-Cost DWH artifacts from {DUCKDB_PATH}...")
    dashboard_snapshot, sql_schema, dbt_lineage = build_artifacts(DUCKDB_PATH)

    # Check reconciliation before publishing
    unreconciled = [
        r for r in dashboard_snapshot["reconciliationAudit"] if not r.get("is_reconciled")
    ]
    if unreconciled:
        print(f"ERROR: Reconciliation check failed: {unreconciled}", file=sys.stderr)
        return 1

    version_sha = hashlib.sha256(
        json.dumps(dashboard_snapshot, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()[:16]

    print("Uploading JSON artifacts to Supabase app_auth.dwh_artifacts...")
    sb_rpc(
        supabase_url,
        anon_key,
        "admin_dwh_put_json",
        {
            "p_secret": admin_secret,
            "p_key": "dashboard_snapshot",
            "p_version_sha": version_sha,
            "p_payload": dashboard_snapshot,
        },
    )
    sb_rpc(
        supabase_url,
        anon_key,
        "admin_dwh_put_json",
        {
            "p_secret": admin_secret,
            "p_key": "sql_schema",
            "p_version_sha": version_sha,
            "p_payload": sql_schema,
        },
    )
    sb_rpc(
        supabase_url,
        anon_key,
        "admin_dwh_put_json",
        {
            "p_secret": admin_secret,
            "p_key": "dbt_lineage",
            "p_version_sha": version_sha,
            "p_payload": dbt_lineage,
        },
    )

    print("Compressing and uploading DuckDB binary chunks...")
    raw_duckdb = DUCKDB_PATH.read_bytes()
    gz_duckdb = gzip.compress(raw_duckdb, compresslevel=6)
    blob_res = upload_blob(
        supabase_url,
        anon_key,
        admin_secret,
        "duckdb_latest",
        gz_duckdb,
        "application/x-duckdb+gzip",
    )
    print(
        f"Uploaded duckdb_latest: raw={len(raw_duckdb)}B, gz={len(gz_duckdb)}B, "
        f"chunks={blob_res.get('chunk_count')}, sha={blob_res.get('version_sha')}"
    )

    # Upload cold archive partitions (>90 days) if any exist
    archive_manifest_path = ARCHIVE_DIR / "manifest.json"
    archive_uploaded = 0
    if archive_manifest_path.exists():
        manifest = json.loads(archive_manifest_path.read_text(encoding="utf-8"))
        for entry in manifest.get("entries") or []:
            part_path = ARCHIVE_DIR / entry["path"]
            if part_path.exists():
                key = f"archive_{entry['table']}_{entry['partition']}"
                upload_blob(
                    supabase_url,
                    anon_key,
                    admin_secret,
                    key,
                    part_path.read_bytes(),
                    "application/vnd.apache.parquet",
                )
                archive_uploaded += 1

    total_rows = sum(
        int(r.get("row_count") or 0)
        for r in dashboard_snapshot["pipelineHealth"]
        if r.get("layer") == "bronze"
    )
    details = {
        "engine": "duckdb+dbt",
        "version_sha": version_sha,
        "duckdb_raw_bytes": len(raw_duckdb),
        "duckdb_gz_bytes": len(gz_duckdb),
        "duckdb_chunks": blob_res.get("chunk_count", 0),
        "archive_partitions_uploaded": archive_uploaded,
        "dbt_models": len(dbt_lineage["models"]),
        "dbt_tests_passed": dbt_lineage["tests_passed"],
        "dbt_tests_failed": dbt_lineage["tests_failed"],
    }
    sb_rpc(
        supabase_url,
        anon_key,
        "admin_record_zero_cost_sync",
        {
            "p_secret": admin_secret,
            "p_status": "succeeded",
            "p_rows": total_rows,
            "p_details": details,
        },
    )
    print(json.dumps({"ok": True, "total_rows": total_rows, **details}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
