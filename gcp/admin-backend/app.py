"""Dedicated GCP Cloud Run Admin Backend API for Study Hub Studio.
Provides BigQuery Medallion Analytics, Read-Only Advanced SQL Workbench,
Cloud Run ELT Job trigger, and the 2027-01-26 GCP Free Trial Kill Switch."""
import datetime as dt
import decimal
import hmac
import json
import os
import re
import time
from typing import Any, Optional

import requests
from fastapi import Depends, FastAPI, Header, HTTPException
from google.cloud import bigquery, run_v2, scheduler_v1
from pydantic import BaseModel, Field

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "erudite-skill-273102")
LOCATION = os.environ.get("GCP_REGION", "us-central1")
MARTS_DATASET = os.environ.get("BQ_MARTS_DATASET", "studyhub_marts")
STAGING_DATASET = os.environ.get("BQ_STAGING_DATASET", "studyhub_staging")
RAW_DATASET = os.environ.get("BQ_RAW_DATASET", "studyhub_raw")
SCHEDULER_JOB = os.environ.get("SCHEDULER_JOB_ID", "studyhub-elt-schedule")
ELT_JOB = os.environ.get("ELT_JOB_ID", "studyhub-elt-ingest")
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_ANON_KEY = os.environ["SUPABASE_ANON_KEY"]
ADMIN_INTERNAL_SECRET = os.environ["ADMIN_INTERNAL_SECRET"]

MAX_BYTES_BILLED = 500_000_000  # 500 MB safety guard
MAX_ROWS = 500
ALLOWED_START_RE = re.compile(r"^\s*(SELECT|WITH)\b", re.IGNORECASE)
FORBIDDEN_KW_RE = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|MERGE|GRANT|REVOKE|CALL|EXPORT|LOAD|BEGIN|COMMIT|ROLLBACK|EXECUTE|SCRIPT)\b",
    re.IGNORECASE,
)

app = FastAPI(title="Study Hub Admin GCP Backend", version="1.0.0")


def verify_internal_secret(x_admin_internal_secret: Optional[str] = Header(default=None)):
    if not x_admin_internal_secret or not hmac.compare_digest(
        x_admin_internal_secret, ADMIN_INTERNAL_SECRET
    ):
        raise HTTPException(status_code=401, detail="Unauthorized internal request.")


def sb_rpc(fn_name: str, payload: dict[str, Any]) -> Any:
    resp = requests.post(
        f"{SUPABASE_URL}/rest/v1/rpc/{fn_name}",
        headers={
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=30,
    )
    resp.raise_for_status()
    return resp.json()


def get_pipeline_settings() -> dict[str, Any]:
    val = sb_rpc("admin_get_settings", {"p_secret": ADMIN_INTERNAL_SECRET}) or {}
    enabled = bool(val.get("enabled", True))
    cutoff = str(val.get("auto_cutoff_date") or "2027-01-26")
    today_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    effective_enabled = enabled and (today_utc < cutoff)
    return {
        **val,
        "enabled": enabled,
        "auto_cutoff_date": cutoff,
        "today_utc": today_utc,
        "effective_enabled": effective_enabled,
    }


def strip_sql_comments_and_strings(sql: str) -> str:
    # Remove block comments, line comments, and single/double-quoted literals
    pattern = r"(--[^\n]*|/\*[\s\S]*?\*/|'(?:\\.|''|[^'\\])*'|\"(?:\\.|\"\"|[^\"\\])*\")"
    return re.sub(pattern, " ", sql)


def validate_readonly_sql(sql: str) -> str:
    raw = (sql or "").strip()
    if not raw:
        raise HTTPException(status_code=400, detail="SQL query cannot be empty.")
    cleaned = strip_sql_comments_and_strings(raw).strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="SQL query cannot be empty.")
    # Allow at most one trailing semicolon
    without_trailing = cleaned.rstrip(";").strip()
    if ";" in without_trailing:
        raise HTTPException(
            status_code=400,
            detail="Only a single read-only SELECT / WITH statement is allowed.",
        )
    if not ALLOWED_START_RE.match(without_trailing):
        raise HTTPException(
            status_code=400,
            detail="Only SELECT or WITH (CTE) read-only queries are allowed.",
        )
    bad = FORBIDDEN_KW_RE.search(without_trailing)
    if bad:
        raise HTTPException(
            status_code=400,
            detail=f"Forbidden SQL keyword detected: {bad.group(1).upper()}.",
        )
    return raw.rstrip().rstrip(";")


def serialize_value(val: Any) -> Any:
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, decimal.Decimal):
        return float(val)
    if isinstance(val, (dt.datetime, dt.date, dt.time)):
        return val.isoformat()
    if isinstance(val, (bytes, bytearray)):
        return val.decode("utf-8", errors="replace")
    if isinstance(val, list):
        return [serialize_value(v) for v in val]
    if isinstance(val, dict):
        return {str(k): serialize_value(v) for k, v in val.items()}
    return str(val)


def bq_query_rows(sql: str, max_results: int = MAX_ROWS) -> list[dict[str, Any]]:
    client = bigquery.Client(project=PROJECT_ID, location=LOCATION)
    job_config = bigquery.QueryJobConfig(
        maximum_bytes_billed=MAX_BYTES_BILLED,
        labels={"datacloud": "antigravity", "app": "studyhub"},
    )
    job = client.query(sql, job_config=job_config)
    rows = job.result(max_results=max_results)
    return [{k: serialize_value(v) for k, v in dict(row).items()} for row in rows]


def get_scheduler_state() -> dict[str, Any]:
    try:
        client = scheduler_v1.CloudSchedulerClient()
        name = client.job_path(PROJECT_ID, LOCATION, SCHEDULER_JOB)
        job = client.get_job(name=name)
        return {
            "exists": True,
            "name": job.name,
            "state": job.state.name,
            "schedule": job.schedule,
            "lastAttemptTime": job.last_attempt_time.isoformat() if job.last_attempt_time else None,
        }
    except Exception as exc:
        return {"exists": False, "state": "UNKNOWN", "error": str(exc)[:200]}


class SqlQueryRequest(BaseModel):
    sql: str = Field(..., min_length=1, max_length=25_000)
    dryRun: bool = False
    maxRows: int = Field(default=200, ge=1, le=MAX_ROWS)


class KillSwitchRequest(BaseModel):
    enabled: bool
    autoCutoffDate: Optional[str] = Field(default="2027-01-26")


@app.get("/health")
def health():
    return {"ok": True, "service": "studyhub-admin-api", "project": PROJECT_ID}


@app.get("/v1/kill-switch", dependencies=[Depends(verify_internal_secret)])
def kill_switch_status():
    settings = get_pipeline_settings()
    scheduler = get_scheduler_state()
    return {"settings": settings, "scheduler": scheduler}


@app.post("/v1/kill-switch", dependencies=[Depends(verify_internal_secret)])
def kill_switch_toggle(body: KillSwitchRequest):
    cutoff = (body.autoCutoffDate or "2027-01-26").strip()
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", cutoff):
        raise HTTPException(status_code=400, detail="autoCutoffDate must be YYYY-MM-DD.")

    scheduler_result = {"action": "none"}
    try:
        client = scheduler_v1.CloudSchedulerClient()
        name = client.job_path(PROJECT_ID, LOCATION, SCHEDULER_JOB)
        if body.enabled:
            job = client.resume_job(name=name)
        else:
            job = client.pause_job(name=name)
        scheduler_result = {"action": "resumed" if body.enabled else "paused", "state": job.state.name}
    except Exception as exc:
        scheduler_result = {"action": "error", "error": str(exc)[:240]}

    updated = sb_rpc(
        "admin_set_gcp_switch",
        {
            "p_secret": ADMIN_INTERNAL_SECRET,
            "p_enabled": body.enabled,
            "p_cutoff_date": cutoff,
        },
    )
    return {
        "ok": True,
        "settings": {**updated, "effective_enabled": body.enabled},
        "scheduler": scheduler_result,
    }


@app.post("/v1/pipeline/sync", dependencies=[Depends(verify_internal_secret)])
def trigger_pipeline_sync():
    settings = get_pipeline_settings()
    if not settings["effective_enabled"]:
        return {
            "ok": False,
            "gcpDisabled": True,
            "message": "GCP Kill Switch is OFF or cutoff date reached.",
        }

    client = run_v2.JobsClient()
    job_name = f"projects/{PROJECT_ID}/locations/{LOCATION}/jobs/{ELT_JOB}"
    operation = client.run_job(name=job_name)
    exec_name = getattr(operation.metadata, "name", None) if hasattr(operation, "metadata") else None
    return {
        "ok": True,
        "job": ELT_JOB,
        "operation": operation.operation.name if hasattr(operation, "operation") else str(operation),
        "execution": exec_name,
    }


@app.get("/v1/dashboard", dependencies=[Depends(verify_internal_secret)])
def get_dashboard():
    settings = get_pipeline_settings()
    scheduler = get_scheduler_state()
    if not settings["effective_enabled"]:
        return {
            "gcpDisabled": True,
            "settings": settings,
            "scheduler": scheduler,
        }

    try:
        daily_kpis = bq_query_rows(
            f"SELECT * FROM `{PROJECT_ID}.{MARTS_DATASET}.mart_daily_kpis` ORDER BY metric_date ASC LIMIT 90"
        )
        categories = bq_query_rows(
            f"SELECT * FROM `{PROJECT_ID}.{MARTS_DATASET}.mart_category_breakdown` ORDER BY template_count DESC, hub_count DESC"
        )
        users = bq_query_rows(
            f"SELECT * FROM `{PROJECT_ID}.{MARTS_DATASET}.mart_user_engagement` LIMIT 50"
        )
        pipeline_health = bq_query_rows(
            f"SELECT * FROM `{PROJECT_ID}.{MARTS_DATASET}.mart_pipeline_health` ORDER BY layer, table_name"
        )
        plan_modes = bq_query_rows(
            f"SELECT plan_mode, COUNT(*) AS count, ROUND(SUM(total_hours), 1) AS total_hours FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_hubs` GROUP BY plan_mode"
        )
        template_modes = bq_query_rows(
            f"SELECT plan_mode, COUNT(*) AS count, SUM(clone_count) AS uses FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_templates` GROUP BY plan_mode"
        )
        recent_events = bq_query_rows(
            f"SELECT event_id, event_name, user_id, path, category, source, slug, created_at FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_user_events` ORDER BY created_at DESC LIMIT 30"
        )
        event_breakdown = bq_query_rows(
            f"SELECT event_name, COUNT(*) AS count FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_user_events` GROUP BY event_name ORDER BY count DESC LIMIT 12"
        )
        totals_rows = bq_query_rows(
            f"""
            SELECT
              (SELECT COUNT(*) FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_users`) AS total_users,
              (SELECT COUNT(*) FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_hubs`) AS total_hubs,
              (SELECT COUNT(*) FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_templates`) AS total_templates,
              (SELECT COALESCE(SUM(clone_count), 0) FROM `{PROJECT_ID}.{MARTS_DATASET}.dim_templates`) AS total_template_uses,
              (SELECT COUNT(*) FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_study_tasks`) AS total_tasks,
              (SELECT COUNTIF(is_done) FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_study_tasks`) AS done_tasks,
              (SELECT COALESCE(ROUND(SUM(hours), 1), 0) FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_study_tasks`) AS total_hours,
              (SELECT COALESCE(ROUND(SUM(completed_hours), 1), 0) FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_study_tasks`) AS done_hours,
              (SELECT COUNT(*) FROM `{PROJECT_ID}.{MARTS_DATASET}.fact_user_events`) AS total_events
            """
        )
        return {
            "gcpDisabled": False,
            "settings": settings,
            "scheduler": scheduler,
            "totals": totals_rows[0] if totals_rows else {},
            "dailyKpis": daily_kpis,
            "categories": categories,
            "planModes": plan_modes,
            "templateModes": template_modes,
            "users": users,
            "pipelineHealth": pipeline_health,
            "recentEvents": recent_events,
            "eventBreakdown": event_breakdown,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"BigQuery dashboard error: {str(exc)[:400]}")


@app.get("/v1/sql/schema", dependencies=[Depends(verify_internal_secret)])
def get_sql_schema():
    settings = get_pipeline_settings()
    if not settings["effective_enabled"]:
        return {"gcpDisabled": True, "datasets": []}

    datasets_out = []
    for ds in (MARTS_DATASET, STAGING_DATASET, RAW_DATASET):
        rows = bq_query_rows(
            f"""
            SELECT table_name, column_name, data_type, ordinal_position
            FROM `{PROJECT_ID}.{ds}.INFORMATION_SCHEMA.COLUMNS`
            ORDER BY table_name, ordinal_position
            """,
            max_results=500,
        )
        by_table: dict[str, list[dict[str, str]]] = {}
        for r in rows:
            by_table.setdefault(r["table_name"], []).append(
                {"name": r["column_name"], "type": r["data_type"]}
            )
        datasets_out.append(
            {
                "dataset": ds,
                "tables": [{"name": t, "columns": cols} for t, cols in by_table.items()],
            }
        )
    return {"gcpDisabled": False, "project": PROJECT_ID, "datasets": datasets_out}


@app.post("/v1/sql/query", dependencies=[Depends(verify_internal_secret)])
def run_sql_query(body: SqlQueryRequest):
    settings = get_pipeline_settings()
    if not settings["effective_enabled"]:
        return {"gcpDisabled": True, "columns": [], "rows": []}

    sql = validate_readonly_sql(body.sql)
    client = bigquery.Client(project=PROJECT_ID, location=LOCATION)
    started = time.perf_counter()

    if body.dryRun:
        job_config = bigquery.QueryJobConfig(
            dry_run=True,
            use_query_cache=False,
            labels={"datacloud": "antigravity", "app": "studyhub"},
        )
        try:
            job = client.query(sql, job_config=job_config)
            return {
                "dryRun": True,
                "bytesProcessed": job.total_bytes_processed or 0,
                "estimatedCostUsd": round(((job.total_bytes_processed or 0) / (1024**4)) * 6.25, 6),
                "maxBytesBilled": MAX_BYTES_BILLED,
                "durationMs": int((time.perf_counter() - started) * 1000),
            }
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)[:500])

    job_config = bigquery.QueryJobConfig(
        maximum_bytes_billed=MAX_BYTES_BILLED,
        labels={"datacloud": "antigravity", "app": "studyhub"},
    )
    try:
        job = client.query(sql, job_config=job_config)
        result = job.result(max_results=body.maxRows)
        columns = [field.name for field in result.schema]
        rows = [{k: serialize_value(v) for k, v in dict(row).items()} for row in result]
        return {
            "dryRun": False,
            "jobId": job.job_id,
            "columns": columns,
            "rows": rows,
            "rowCount": len(rows),
            "bytesProcessed": job.total_bytes_processed or 0,
            "bytesBilled": job.total_bytes_billed or 0,
            "cacheHit": bool(job.cache_hit),
            "durationMs": int((time.perf_counter() - started) * 1000),
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:600])
