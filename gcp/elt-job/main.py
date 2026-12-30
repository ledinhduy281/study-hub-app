"""Cloud Run Job: Extract Supabase operational & telemetry tables -> GCS NDJSON
-> BigQuery studyhub_raw (Bronze) -> GCP Dataform WorkflowInvocation (Silver & Gold)."""
import datetime as dt
import json
import os
import sys
import time
import uuid

import requests
from google.cloud import bigquery, storage
from google.cloud import dataform_v1beta1 as dataform

PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "erudite-skill-273102")
LOCATION = os.environ.get("GCP_REGION", "us-central1")
BUCKET_NAME = os.environ.get("GCS_BUCKET", "studyhub-lake-erudite-skill-273102")
RAW_DATASET = os.environ.get("BQ_RAW_DATASET", "studyhub_raw")
DATAFORM_REPO = os.environ.get("DATAFORM_REPO_ID", "studyhub-warehouse")
DATAFORM_WORKSPACE = os.environ.get("DATAFORM_WORKSPACE_ID", "studyhub-prod")
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_ANON_KEY = os.environ["SUPABASE_ANON_KEY"]
ADMIN_INTERNAL_SECRET = os.environ["ADMIN_INTERNAL_SECRET"]

TABLE_SCHEMAS = {
    "profiles": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("username", "STRING"),
        bigquery.SchemaField("display_name", "STRING"),
        bigquery.SchemaField("email", "STRING"),
        bigquery.SchemaField("role", "STRING"),
        bigquery.SchemaField("status", "STRING"),
        bigquery.SchemaField("bio", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "study_hubs": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("owner_id", "STRING"),
        bigquery.SchemaField("slug", "STRING"),
        bigquery.SchemaField("title", "STRING"),
        bigquery.SchemaField("description", "STRING"),
        bigquery.SchemaField("category", "STRING"),
        bigquery.SchemaField("start_date", "STRING"),
        bigquery.SchemaField("weekday_hours", "FLOAT64"),
        bigquery.SchemaField("weekend_hours", "FLOAT64"),
        bigquery.SchemaField("rest_ranges", "STRING"),
        bigquery.SchemaField("is_public", "BOOL"),
        bigquery.SchemaField("cloned_from_template_id", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("updated_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "exams": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("code", "STRING"),
        bigquery.SchemaField("name", "STRING"),
        bigquery.SchemaField("tag", "STRING"),
        bigquery.SchemaField("color", "STRING"),
        bigquery.SchemaField("exam_date", "STRING"),
        bigquery.SchemaField("exam_time", "STRING"),
        bigquery.SchemaField("location_name", "STRING"),
        bigquery.SchemaField("map_url", "STRING"),
        bigquery.SchemaField("mode", "STRING"),
        bigquery.SchemaField("est_hours", "FLOAT64"),
        bigquery.SchemaField("result", "STRING"),
        bigquery.SchemaField("links", "STRING"),
        bigquery.SchemaField("is_past", "BOOL"),
        bigquery.SchemaField("position", "INT64"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "schedule_days": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("date", "STRING"),
        bigquery.SchemaField("day_type", "STRING"),
        bigquery.SchemaField("exam_id", "STRING"),
        bigquery.SchemaField("rest_label", "STRING"),
        bigquery.SchemaField("note", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "schedule_tasks": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("day_id", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("exam_id", "STRING"),
        bigquery.SchemaField("title", "STRING"),
        bigquery.SchemaField("hours", "FLOAT64"),
        bigquery.SchemaField("resource_url", "STRING"),
        bigquery.SchemaField("tip", "STRING"),
        bigquery.SchemaField("is_done", "BOOL"),
        bigquery.SchemaField("position", "INT64"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "curriculum_domains": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("exam_id", "STRING"),
        bigquery.SchemaField("title", "STRING"),
        bigquery.SchemaField("resource_url", "STRING"),
        bigquery.SchemaField("resource_label", "STRING"),
        bigquery.SchemaField("lab_description", "STRING"),
        bigquery.SchemaField("lessons", "STRING"),
        bigquery.SchemaField("note", "STRING"),
        bigquery.SchemaField("position", "INT64"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "quiz_banks": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("owner_id", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("title", "STRING"),
        bigquery.SchemaField("description", "STRING"),
        bigquery.SchemaField("source_url", "STRING"),
        bigquery.SchemaField("pass_threshold", "INT64"),
        bigquery.SchemaField("case_studies", "STRING"),
        bigquery.SchemaField("questions", "STRING"),
        bigquery.SchemaField("is_public", "BOOL"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "quiz_progress": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("quiz_id", "STRING"),
        bigquery.SchemaField("user_id", "STRING"),
        bigquery.SchemaField("answers", "STRING"),
        bigquery.SchemaField("wrong_ids", "STRING"),
        bigquery.SchemaField("bookmarks", "STRING"),
        bigquery.SchemaField("exam_attempts", "STRING"),
        bigquery.SchemaField("updated_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "templates": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("slug", "STRING"),
        bigquery.SchemaField("author_id", "STRING"),
        bigquery.SchemaField("author_name", "STRING"),
        bigquery.SchemaField("title", "STRING"),
        bigquery.SchemaField("description", "STRING"),
        bigquery.SchemaField("category", "STRING"),
        bigquery.SchemaField("difficulty", "STRING"),
        bigquery.SchemaField("total_hours", "FLOAT64"),
        bigquery.SchemaField("exam_count", "INT64"),
        bigquery.SchemaField("status", "STRING"),
        bigquery.SchemaField("is_featured", "BOOL"),
        bigquery.SchemaField("is_official", "BOOL"),
        bigquery.SchemaField("clone_count", "INT64"),
        bigquery.SchemaField("payload", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("updated_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "audit_logs": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("actor_id", "STRING"),
        bigquery.SchemaField("actor_email", "STRING"),
        bigquery.SchemaField("action", "STRING"),
        bigquery.SchemaField("target_type", "STRING"),
        bigquery.SchemaField("target_id", "STRING"),
        bigquery.SchemaField("metadata", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "app_events": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("event_name", "STRING"),
        bigquery.SchemaField("user_id", "STRING"),
        bigquery.SchemaField("path", "STRING"),
        bigquery.SchemaField("hub_id", "STRING"),
        bigquery.SchemaField("template_id", "STRING"),
        bigquery.SchemaField("category", "STRING"),
        bigquery.SchemaField("metadata", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
    "sre_http_metrics": [
        bigquery.SchemaField("id", "STRING"),
        bigquery.SchemaField("service", "STRING"),
        bigquery.SchemaField("route", "STRING"),
        bigquery.SchemaField("method", "STRING"),
        bigquery.SchemaField("status_code", "INT64"),
        bigquery.SchemaField("latency_ms", "INT64"),
        bigquery.SchemaField("is_error", "BOOL"),
        bigquery.SchemaField("source", "STRING"),
        bigquery.SchemaField("created_at", "STRING"),
        bigquery.SchemaField("_ingested_at", "STRING"),
    ],
}


def sb_rpc(fn_name: str, payload: dict):
    resp = requests.post(
        f"{SUPABASE_URL}/rest/v1/rpc/{fn_name}",
        headers={
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=60,
    )
    resp.raise_for_status()
    return resp.json()


def normalize_row(row: dict, schema: list[bigquery.SchemaField], ingested_at: str) -> dict:
    out = {}
    for field in schema:
        if field.name == "_ingested_at":
            out["_ingested_at"] = ingested_at
            continue
        val = row.get(field.name)
        if val is None:
            out[field.name] = None
        elif field.field_type == "STRING" and isinstance(val, (dict, list)):
            out[field.name] = json.dumps(val, ensure_ascii=False)
        else:
            out[field.name] = val
    return out


def run_dataform_invocation() -> dict:
    client = dataform.DataformClient()
    parent = f"projects/{PROJECT_ID}/locations/{LOCATION}/repositories/{DATAFORM_REPO}"
    workspace = f"{parent}/workspaces/{DATAFORM_WORKSPACE}"

    print("Compiling Dataform workspace...")
    comp = client.create_compilation_result(
        request=dataform.CreateCompilationResultRequest(
            parent=parent,
            compilation_result=dataform.CompilationResult(workspace=workspace),
        )
    )
    if comp.compilation_errors:
        raise RuntimeError(f"Dataform compilation failed: {comp.compilation_errors}")

    print(f"Starting Dataform workflow invocation ({comp.name})...")
    inv = client.create_workflow_invocation(
        request=dataform.CreateWorkflowInvocationRequest(
            parent=parent,
            workflow_invocation=dataform.WorkflowInvocation(
                compilation_result=comp.name,
                invocation_config=dataform.InvocationConfig(
                    transitive_dependencies_included=True,
                    transitive_dependents_included=True,
                    service_account=f"studyhub-admin-sa@{PROJECT_ID}.iam.gserviceaccount.com",
                ),
            ),
        )
    )

    inv_name = inv.name
    for _ in range(90):
        status = client.get_workflow_invocation(name=inv_name)
        state_name = status.state.name
        if state_name in ("SUCCEEDED", "FAILED", "CANCELLED"):
            print(f"Dataform invocation finished with state={state_name}")
            if state_name != "SUCCEEDED":
                raise RuntimeError(f"Dataform workflow ended in state {state_name}")
            return {"invocation": inv_name, "state": state_name}
        time.sleep(3)

    raise TimeoutError(f"Dataform invocation timed out: {inv_name}")


def main():
    # 1. Respect Kill Switch & auto cutoff date
    settings = sb_rpc("admin_get_settings", {"p_secret": ADMIN_INTERNAL_SECRET}) or {}
    enabled = bool(settings.get("enabled", True))
    cutoff = str(settings.get("auto_cutoff_date") or "2027-01-26")
    today_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    if not enabled or today_utc >= cutoff:
        print(f"GCP Kill Switch active (enabled={enabled}, cutoff={cutoff}, today={today_utc}). Exiting cleanly.")
        return

    # 2. Extract snapshot from Supabase
    ingested_at = dt.datetime.now(dt.timezone.utc).isoformat()
    run_id = uuid.uuid4().hex[:8]
    dt_part = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")

    print("Exporting operational tables from Supabase...")
    export = sb_rpc("admin_warehouse_export", {"p_secret": ADMIN_INTERNAL_SECRET})

    storage_client = storage.Client(project=PROJECT_ID)
    bucket = storage_client.bucket(BUCKET_NAME)
    bq_client = bigquery.Client(project=PROJECT_ID, location=LOCATION)

    total_rows = 0
    row_counts = {}

    for tbl_name, schema in TABLE_SCHEMAS.items():
        raw_rows = export.get(tbl_name) or []
        norm_rows = [normalize_row(r, schema, ingested_at) for r in raw_rows]
        row_counts[tbl_name] = len(norm_rows)
        total_rows += len(norm_rows)

        blob_path = f"snapshots/dt={dt_part}/{run_id}/{tbl_name}.ndjson"
        blob = bucket.blob(blob_path)
        ndjson = "\n".join(json.dumps(r, ensure_ascii=False) for r in norm_rows)
        blob.upload_from_string(ndjson, content_type="application/x-ndjson")

        table_ref = f"{PROJECT_ID}.{RAW_DATASET}.{tbl_name}"
        if norm_rows:
            job_config = bigquery.LoadJobConfig(
                source_format=bigquery.SourceFormat.NEWLINE_DELIMITED_JSON,
                schema=schema,
                write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
                labels={"datacloud": "antigravity", "app": "studyhub"},
            )
            load_job = bq_client.load_table_from_uri(
                f"gs://{BUCKET_NAME}/{blob_path}", table_ref, job_config=job_config
            )
            load_job.result()
        else:
            # Ensure empty typed table exists so Dataform staging views never fail
            table = bigquery.Table(table_ref, schema=schema)
            table.labels = {"datacloud": "antigravity", "app": "studyhub"}
            bq_client.create_table(table, exists_ok=True)

        print(f"  Loaded {tbl_name}: {len(norm_rows)} rows -> {table_ref}")

    # 3. Trigger GCP Dataform pipeline (Silver -> Gold + Assertions)
    df_info = run_dataform_invocation()

    # 4. Record sync metadata in Supabase
    sb_rpc(
        "admin_record_sync",
        {
            "p_secret": ADMIN_INTERNAL_SECRET,
            "p_status": "succeeded",
            "p_rows": total_rows,
            "p_details": {
                "run_id": run_id,
                "row_counts": row_counts,
                "dataform": df_info,
                "gcs_prefix": f"gs://{BUCKET_NAME}/snapshots/dt={dt_part}/{run_id}/",
            },
        },
    )
    print(f"ELT pipeline succeeded! Total rows loaded: {total_rows}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ELT ERROR: {exc}", file=sys.stderr)
        try:
            sb_rpc(
                "admin_record_sync",
                {
                    "p_secret": ADMIN_INTERNAL_SECRET,
                    "p_status": "failed",
                    "p_rows": 0,
                    "p_details": {"error": str(exc)[:500]},
                },
            )
        except Exception:
            pass
        sys.exit(1)
