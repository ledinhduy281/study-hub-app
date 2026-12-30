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

import google.auth
from google.auth.transport.requests import Request as GoogleAuthRequest
import requests
from fastapi import Depends, FastAPI, Header, HTTPException, Request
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

app = FastAPI(title="Study Hub Admin GCP Backend", version="1.1.0")
APP_PUBLIC_URL = os.environ.get("APP_PUBLIC_URL", "https://study-hub-app-by-ktane.vercel.app").rstrip("/")
SLO_AVAILABILITY_TARGET = 99.5
SLO_LATENCY_P95_TARGET_MS = 400
SLO_ELT_FRESHNESS_HOURS = 6

RUNBOOKS = [
    {
        "id": "RB-01",
        "title": "High 5xx / Fast Burn-Rate Alert",
        "trigger": "Error burn rate >= 14.4x (1h) or 6.0x (6h)",
        "steps": [
            "Inspect Cloud Logging metric `studyhub_admin_5xx_count` and recent Vercel runtime errors.",
            "Check `/api/health` and Supabase project status (`rtlnrmiuyyeyxfccoozz`).",
            "Verify `NEXT_PUBLIC_SITE_URL` matches `https://study-hub-app-by-ktane.vercel.app`.",
            "Rollback latest Vercel deployment if regression started right after push.",
        ],
    },
    {
        "id": "RB-02",
        "title": "ELT Pipeline Lag > 6h or Dataform Failure",
        "trigger": "last_sync_at older than 6 hours or status=failed",
        "steps": [
            "Verify GCP Kill Switch is ENABLED and today UTC < auto_cutoff_date (`2027-01-26`).",
            "Check Cloud Logging metric `studyhub_elt_failure_count` and Cloud Run Job `studyhub-elt-ingest` logs.",
            "Trigger manual `Sync Now` from `/admin -> GCP & Kill Switch`.",
            "Confirm Dataform assertions (`assert_dim_users_unique_pk`, `assert_fact_tasks_valid_bounds`) pass.",
        ],
    },
    {
        "id": "RB-03",
        "title": "Free Trial Cutoff / Cost Kill Switch",
        "trigger": "Approaching 2027-01-26 or unexpected GCP quota spike",
        "steps": [
            "Flip GCP Kill Switch to OFF in `/admin -> GCP & Kill Switch` (pauses Cloud Scheduler immediately).",
            "Confirm `studyhub-elt-schedule` state reads `PAUSED`.",
            "Main app and `/admin -> Operations` continue running cleanly via Supabase.",
            "Run `bash gcp/scripts/teardown-gcp.sh` to permanently remove `studyhub*` GCP resources.",
        ],
    },
]


@app.middleware("http")
async def structured_sre_logger(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    latency_ms = int((time.perf_counter() - started) * 1000)
    if request.url.path != "/health" or response.status_code >= 400:
        severity = "ERROR" if response.status_code >= 500 else ("WARNING" if response.status_code >= 400 else "INFO")
        print(
            json.dumps(
                {
                    "severity": severity,
                    "service": "studyhub-admin-api",
                    "route": request.url.path,
                    "method": request.method,
                    "status": response.status_code,
                    "latency_ms": latency_ms,
                }
            ),
            flush=True,
        )
    return response


def compute_burn_rate(errors: int, total: int, target_pct: float = SLO_AVAILABILITY_TARGET) -> float:
    if total <= 0:
        return 0.0
    allowed_error_rate = max(0.0001, (100.0 - target_pct) / 100.0)
    observed_error_rate = errors / total
    return round(observed_error_rate / allowed_error_rate, 2)


def get_cloud_logging_guardrails() -> dict[str, Any]:
    try:
        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        creds.refresh(GoogleAuthRequest())
        headers = {"Authorization": f"Bearer {creds.token}"}
        sink_resp = requests.get(
            f"https://logging.googleapis.com/v2/projects/{PROJECT_ID}/sinks/_Default",
            headers=headers,
            timeout=10,
        )
        exclusions = sink_resp.json().get("exclusions", []) if sink_resp.ok else []
        has_exclusion = any(e.get("name") == "studyhub-drop-health-chatter" for e in exclusions)

        metrics_out = []
        for m_name in ("studyhub_elt_failure_count", "studyhub_admin_5xx_count"):
            m_resp = requests.get(
                f"https://logging.googleapis.com/v2/projects/{PROJECT_ID}/metrics/{m_name}",
                headers=headers,
                timeout=10,
            )
            metrics_out.append(
                {
                    "name": m_name,
                    "exists": m_resp.ok,
                    "description": m_resp.json().get("description", "") if m_resp.ok else "",
                }
            )
        return {
            "exclusionActive": has_exclusion,
            "exclusionName": "studyhub-drop-health-chatter",
            "quotaLimit": "50 GiB/mo Always-Free",
            "metrics": metrics_out,
        }
    except Exception as exc:
        return {
            "exclusionActive": False,
            "exclusionName": "studyhub-drop-health-chatter",
            "quotaLimit": "50 GiB/mo Always-Free",
            "metrics": [],
            "error": str(exc)[:200],
        }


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


@app.get("/v1/sre/overview", dependencies=[Depends(verify_internal_secret)])
def sre_overview():
    settings = get_pipeline_settings()
    scheduler = get_scheduler_state()
    sb_sre = sb_rpc("admin_sre_summary", {"p_secret": ADMIN_INTERNAL_SECRET}) or {}
    totals = sb_sre.get("totals") or {}
    win1h = sb_sre.get("window1h") or {"total": 0, "errors": 0}
    win6h = sb_sre.get("window6h") or {"total": 0, "errors": 0}

    availability = float(totals.get("availabilityPct", 100.0))
    p95_ms = float(totals.get("p95LatencyMs", 0.0))
    total_reqs = int(totals.get("totalRequests", 0))
    total_errs = int(totals.get("errorCount", 0))

    allowed_err_pct = 100.0 - SLO_AVAILABILITY_TARGET  # 0.5%
    observed_err_pct = (total_errs / total_reqs * 100.0) if total_reqs > 0 else 0.0
    error_budget_remaining = max(0.0, round((1.0 - (observed_err_pct / allowed_err_pct)) * 100.0, 1))
    burn_1h = compute_burn_rate(int(win1h.get("errors", 0)), int(win1h.get("total", 0)))
    burn_6h = compute_burn_rate(int(win6h.get("errors", 0)), int(win6h.get("total", 0)))

    if burn_1h >= 14.4:
        burn_alert = "PAGE_CRITICAL"
    elif burn_6h >= 6.0:
        burn_alert = "PAGE_URGENT"
    elif burn_1h >= 2.0 or burn_6h >= 2.0:
        burn_alert = "WARNING"
    else:
        burn_alert = "OK"

    # Compute ELT freshness lag in hours
    freshness_hours = None
    last_sync_at = settings.get("last_sync_at")
    if last_sync_at:
        try:
            ts = dt.datetime.fromisoformat(str(last_sync_at).replace("Z", "+00:00"))
            freshness_hours = round((dt.datetime.now(dt.timezone.utc) - ts).total_seconds() / 3600.0, 2)
        except Exception:
            freshness_hours = None

    bq_signals = []
    if settings["effective_enabled"]:
        try:
            bq_signals = bq_query_rows(
                f"SELECT * FROM `{PROJECT_ID}.{MARTS_DATASET}.mart_sre_golden_signals` LIMIT 50"
            )
        except Exception:
            bq_signals = []

    logging_guardrails = get_cloud_logging_guardrails()
    slos = [
        {
            "id": "availability",
            "name": "Availability",
            "target": f">= {SLO_AVAILABILITY_TARGET}%",
            "current": f"{availability}%",
            "ok": availability >= SLO_AVAILABILITY_TARGET,
        },
        {
            "id": "latency_p95",
            "name": "Latency (p95)",
            "target": f"<= {SLO_LATENCY_P95_TARGET_MS} ms",
            "current": f"{p95_ms} ms",
            "ok": total_reqs == 0 or p95_ms <= SLO_LATENCY_P95_TARGET_MS,
        },
        {
            "id": "elt_freshness",
            "name": "ELT Freshness",
            "target": f"<= {SLO_ELT_FRESHNESS_HOURS} h",
            "current": f"{freshness_hours} h" if freshness_hours is not None else "Pending",
            "ok": freshness_hours is not None and freshness_hours <= SLO_ELT_FRESHNESS_HOURS,
        },
        {
            "id": "data_quality",
            "name": "Dataform Quality",
            "target": "100% pass",
            "current": "PASS" if settings.get("last_sync_status") == "succeeded" else str(settings.get("last_sync_status") or "PENDING").upper(),
            "ok": settings.get("last_sync_status") == "succeeded",
        },
    ]

    return {
        "gcpDisabled": not settings["effective_enabled"],
        "releaseGate": "FREEZE_FEATURE_RELEASES" if error_budget_remaining <= 0 else "ALLOW_RELEASES",
        "errorBudgetRemainingPct": error_budget_remaining,
        "burnRate1h": burn_1h,
        "burnRate6h": burn_6h,
        "burnAlert": burn_alert,
        "slos": slos,
        "totals": totals,
        "routes": sb_sre.get("routes") or [],
        "recentProbes": sb_sre.get("recent") or [],
        "bqSignals": bq_signals,
        "loggingGuardrails": logging_guardrails,
        "scheduler": scheduler,
        "settings": settings,
        "runbooks": RUNBOOKS,
    }


@app.post("/v1/sre/probe", dependencies=[Depends(verify_internal_secret)])
def run_sre_probe():
    settings = get_pipeline_settings()
    targets = [
        ("vercel-app", "/"),
        ("vercel-app", "/api/health"),
        ("vercel-app", "/templates"),
        ("vercel-app", "/templates/noi-khoa-guideline-30-ngay"),
        ("vercel-app", "/login"),
    ]
    samples = []
    for svc, route in targets:
        started = time.perf_counter()
        try:
            resp = requests.get(f"{APP_PUBLIC_URL}{route}", timeout=12)
            latency = int((time.perf_counter() - started) * 1000)
            code = resp.status_code
            samples.append(
                {
                    "service": svc,
                    "route": route,
                    "method": "GET",
                    "status_code": code,
                    "latency_ms": latency,
                    "is_error": code >= 500,
                    "source": "probe",
                }
            )
        except Exception:
            latency = int((time.perf_counter() - started) * 1000)
            samples.append(
                {
                    "service": svc,
                    "route": route,
                    "method": "GET",
                    "status_code": 599,
                    "latency_ms": latency,
                    "is_error": True,
                    "source": "probe",
                }
            )

    if settings["effective_enabled"]:
        started = time.perf_counter()
        try:
            bq_query_rows("SELECT 1 AS ping", max_results=1)
            samples.append(
                {
                    "service": "gcp-bigquery",
                    "route": "SELECT 1",
                    "method": "SQL",
                    "status_code": 200,
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                    "is_error": False,
                    "source": "probe",
                }
            )
        except Exception:
            samples.append(
                {
                    "service": "gcp-bigquery",
                    "route": "SELECT 1",
                    "method": "SQL",
                    "status_code": 500,
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                    "is_error": True,
                    "source": "probe",
                }
            )

    inserted = sb_rpc(
        "admin_record_sre_probe",
        {"p_secret": ADMIN_INTERNAL_SECRET, "p_samples": samples},
    )
    return {"ok": True, "inserted": inserted, "samples": samples}
