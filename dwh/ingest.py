"""Zero-Cost DWH Ingestion: Supabase admin_warehouse_export (12 tables)
-> PII Stripping at Bronze -> Typed DuckDB staging DB -> Row-Count Guard
-> Bronze Parquet (zstd) + Cold Archive Parquet (>90d) -> Atomic swap."""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import shutil
import sys
import uuid
from pathlib import Path
from typing import Any

import duckdb
import requests

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
BRONZE_DIR = DATA_DIR / "bronze"
ARCHIVE_DIR = DATA_DIR / "archive"
STAGING_DB = DATA_DIR / "studyhub_staging.duckdb"
TARGET_DB = DATA_DIR / "studyhub_dwh.duckdb"

EXPECTED_TABLES = (
    "profiles",
    "study_hubs",
    "exams",
    "schedule_days",
    "schedule_tasks",
    "curriculum_domains",
    "quiz_banks",
    "quiz_progress",
    "templates",
    "audit_logs",
    "app_events",
    "sre_http_metrics",
)

# Explicit typed schemas for Bronze (no raw email / actor_email / password_hash)
BRONZE_SCHEMAS: dict[str, list[tuple[str, str]]] = {
    "profiles": [
        ("id", "VARCHAR"),
        ("username", "VARCHAR"),
        ("display_name", "VARCHAR"),
        ("email_domain", "VARCHAR"),
        ("email_hash", "VARCHAR"),
        ("role", "VARCHAR"),
        ("status", "VARCHAR"),
        ("bio", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "study_hubs": [
        ("id", "VARCHAR"),
        ("owner_id", "VARCHAR"),
        ("slug", "VARCHAR"),
        ("title", "VARCHAR"),
        ("description", "VARCHAR"),
        ("category", "VARCHAR"),
        ("start_date", "DATE"),
        ("weekday_hours", "DOUBLE"),
        ("weekend_hours", "DOUBLE"),
        ("rest_ranges", "VARCHAR"),
        ("is_public", "BOOLEAN"),
        ("cloned_from_template_id", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("updated_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "exams": [
        ("id", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("code", "VARCHAR"),
        ("name", "VARCHAR"),
        ("tag", "VARCHAR"),
        ("color", "VARCHAR"),
        ("exam_date", "DATE"),
        ("exam_time", "VARCHAR"),
        ("location_name", "VARCHAR"),
        ("map_url", "VARCHAR"),
        ("mode", "VARCHAR"),
        ("est_hours", "DOUBLE"),
        ("result", "VARCHAR"),
        ("links", "VARCHAR"),
        ("is_past", "BOOLEAN"),
        ("position", "BIGINT"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "schedule_days": [
        ("id", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("date", "DATE"),
        ("day_type", "VARCHAR"),
        ("exam_id", "VARCHAR"),
        ("rest_label", "VARCHAR"),
        ("note", "VARCHAR"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "schedule_tasks": [
        ("id", "VARCHAR"),
        ("day_id", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("exam_id", "VARCHAR"),
        ("title", "VARCHAR"),
        ("hours", "DOUBLE"),
        ("resource_url", "VARCHAR"),
        ("tip", "VARCHAR"),
        ("is_done", "BOOLEAN"),
        ("position", "BIGINT"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "curriculum_domains": [
        ("id", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("exam_id", "VARCHAR"),
        ("title", "VARCHAR"),
        ("resource_url", "VARCHAR"),
        ("resource_label", "VARCHAR"),
        ("lab_description", "VARCHAR"),
        ("lessons", "VARCHAR"),
        ("note", "VARCHAR"),
        ("position", "BIGINT"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "quiz_banks": [
        ("id", "VARCHAR"),
        ("owner_id", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("title", "VARCHAR"),
        ("description", "VARCHAR"),
        ("source_url", "VARCHAR"),
        ("pass_threshold", "BIGINT"),
        ("case_studies", "VARCHAR"),
        ("questions", "VARCHAR"),
        ("is_public", "BOOLEAN"),
        ("created_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "quiz_progress": [
        ("id", "VARCHAR"),
        ("quiz_id", "VARCHAR"),
        ("user_id", "VARCHAR"),
        ("answers", "VARCHAR"),
        ("wrong_ids", "VARCHAR"),
        ("bookmarks", "VARCHAR"),
        ("exam_attempts", "VARCHAR"),
        ("updated_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "templates": [
        ("id", "VARCHAR"),
        ("slug", "VARCHAR"),
        ("author_id", "VARCHAR"),
        ("author_name", "VARCHAR"),
        ("title", "VARCHAR"),
        ("description", "VARCHAR"),
        ("category", "VARCHAR"),
        ("difficulty", "VARCHAR"),
        ("total_hours", "DOUBLE"),
        ("exam_count", "BIGINT"),
        ("status", "VARCHAR"),
        ("is_featured", "BOOLEAN"),
        ("is_official", "BOOLEAN"),
        ("clone_count", "BIGINT"),
        ("payload", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("updated_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "audit_logs": [
        ("id", "VARCHAR"),
        ("actor_id", "VARCHAR"),
        ("actor_email_hash", "VARCHAR"),
        ("action", "VARCHAR"),
        ("target_type", "VARCHAR"),
        ("target_id", "VARCHAR"),
        ("metadata", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "app_events": [
        ("id", "VARCHAR"),
        ("event_name", "VARCHAR"),
        ("user_id", "VARCHAR"),
        ("path", "VARCHAR"),
        ("hub_id", "VARCHAR"),
        ("template_id", "VARCHAR"),
        ("category", "VARCHAR"),
        ("metadata", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
    "sre_http_metrics": [
        ("id", "VARCHAR"),
        ("service", "VARCHAR"),
        ("route", "VARCHAR"),
        ("method", "VARCHAR"),
        ("status_code", "BIGINT"),
        ("latency_ms", "BIGINT"),
        ("is_error", "BOOLEAN"),
        ("source", "VARCHAR"),
        ("created_at", "TIMESTAMPTZ"),
        ("_loaded_at", "TIMESTAMPTZ"),
        ("_batch_id", "VARCHAR"),
    ],
}


def hash_email(raw_email: Any) -> str | None:
    if not raw_email:
        return None
    normalized = str(raw_email).strip().lower()
    if not normalized:
        return None
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:12]


def extract_email_domain(raw_email: Any) -> str | None:
    if not raw_email:
        return None
    normalized = str(raw_email).strip().lower()
    if "@" not in normalized:
        return None
    domain = normalized.rsplit("@", 1)[1].strip()
    return domain if domain else None


def strip_pii(table: str, row: dict[str, Any]) -> dict[str, Any]:
    """Remove raw PII fields before writing anything to Bronze."""
    cleaned = dict(row)
    cleaned.pop("password_hash", None)
    if table == "profiles":
        raw_email = cleaned.pop("email", None)
        cleaned["email_domain"] = extract_email_domain(raw_email)
        cleaned["email_hash"] = hash_email(raw_email)
    elif table == "audit_logs":
        raw_actor = cleaned.pop("actor_email", None)
        cleaned["actor_email_hash"] = hash_email(raw_actor)
    return cleaned


def coerce_value(val: Any, col_type: str) -> Any:
    if val is None or val == "":
        return None
    if col_type == "VARCHAR":
        if isinstance(val, (dict, list)):
            return json.dumps(val, ensure_ascii=False)
        return str(val)
    if col_type == "DOUBLE":
        try:
            return float(val)
        except (TypeError, ValueError):
            return None
    if col_type == "BIGINT":
        try:
            return int(float(val))
        except (TypeError, ValueError):
            return None
    if col_type == "BOOLEAN":
        if isinstance(val, bool):
            return val
        if isinstance(val, (int, float)):
            return bool(val)
        s = str(val).strip().lower()
        if s in ("true", "1", "t", "yes"):
            return True
        if s in ("false", "0", "f", "no"):
            return False
        return None
    if col_type == "DATE":
        s = str(val).strip()
        if len(s) >= 10:
            s = s[:10]
        try:
            return dt.date.fromisoformat(s)
        except ValueError:
            return None
    if col_type == "TIMESTAMPTZ":
        s = str(val).strip().replace("Z", "+00:00")
        try:
            parsed = dt.datetime.fromisoformat(s)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            return parsed
        except ValueError:
            return None
    return val


def normalize_row(
    table: str, row: dict[str, Any], loaded_at: dt.datetime, batch_id: str
) -> list[Any]:
    cleaned = strip_pii(table, row)
    schema = BRONZE_SCHEMAS[table]
    out: list[Any] = []
    for col_name, col_type in schema:
        if col_name == "_loaded_at":
            out.append(loaded_at)
        elif col_name == "_batch_id":
            out.append(batch_id)
        else:
            out.append(coerce_value(cleaned.get(col_name), col_type))
    return out


def fetch_supabase_export(supabase_url: str, anon_key: str, admin_secret: str) -> dict[str, list[dict[str, Any]]]:
    url = f"{supabase_url.rstrip('/')}/rest/v1/rpc/admin_warehouse_export"
    resp = requests.post(
        url,
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {anon_key}",
            "Content-Type": "application/json",
        },
        json={"p_secret": admin_secret},
        timeout=90,
    )
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict):
        raise ValueError("Unexpected response format from admin_warehouse_export RPC.")
    missing = [t for t in EXPECTED_TABLES if t not in payload]
    if missing:
        raise ValueError(f"Export missing expected tables: {', '.join(missing)}")
    return payload


def build_bronze_duckdb(
    export: dict[str, list[dict[str, Any]]],
    loaded_at: dt.datetime | None = None,
    batch_id: str | None = None,
    staging_path: Path = STAGING_DB,
    target_path: Path = TARGET_DB,
    bronze_dir: Path = BRONZE_DIR,
    archive_dir: Path = ARCHIVE_DIR,
) -> dict[str, Any]:
    loaded_at = loaded_at or dt.datetime.now(dt.timezone.utc)
    batch_id = batch_id or str(uuid.uuid4())[:8]

    staging_path.parent.mkdir(parents=True, exist_ok=True)
    bronze_dir.mkdir(parents=True, exist_ok=True)
    archive_dir.mkdir(parents=True, exist_ok=True)
    if staging_path.exists():
        staging_path.unlink()

    con = duckdb.connect(str(staging_path))
    row_counts: dict[str, int] = {}
    archive_entries: list[dict[str, Any]] = []
    try:
        con.execute("CREATE SCHEMA IF NOT EXISTS bronze")
        con.execute("CREATE SCHEMA IF NOT EXISTS silver")
        con.execute("CREATE SCHEMA IF NOT EXISTS gold")

        for table in EXPECTED_TABLES:
            schema = BRONZE_SCHEMAS[table]
            cols_sql = ", ".join(f'"{name}" {dtype}' for name, dtype in schema)
            target_tbl = f"bronze.brz_{table}"
            con.execute(f"DROP TABLE IF EXISTS {target_tbl}")
            con.execute(f"CREATE TABLE {target_tbl} ({cols_sql})")

            raw_rows = export.get(table) or []
            normalized = [normalize_row(table, r, loaded_at, batch_id) for r in raw_rows]
            if normalized:
                placeholders = ", ".join(["?"] * len(schema))
                con.executemany(
                    f"INSERT INTO {target_tbl} VALUES ({placeholders})",
                    normalized,
                )

            loaded_count = con.execute(f"SELECT COUNT(*) FROM {target_tbl}").fetchone()[0]
            if loaded_count != len(raw_rows):
                raise RuntimeError(
                    f"Row count mismatch for {target_tbl}: expected {len(raw_rows)}, got {loaded_count}"
                )
            row_counts[table] = int(loaded_count)

            parquet_out = bronze_dir / f"brz_{table}.parquet"
            con.execute(
                f"COPY {target_tbl} TO '{parquet_out.as_posix()}' (FORMAT PARQUET, COMPRESSION ZSTD)"
            )

        # Cold Archive (>90 days) for high-volume append-only telemetry tables
        cutoff_dt = (loaded_at - dt.timedelta(days=90)).isoformat()
        for cold_table in ("app_events", "sre_http_metrics"):
            months = con.execute(
                f"""
                SELECT strftime(created_at AT TIME ZONE 'UTC', '%Y-%m') AS ym, COUNT(*) AS cnt
                FROM bronze.brz_{cold_table}
                WHERE created_at IS NOT NULL AND created_at < TIMESTAMPTZ '{cutoff_dt}'
                GROUP BY 1
                ORDER BY 1
                """
            ).fetchall()
            for ym, cnt in months:
                if not ym:
                    continue
                part_dir = archive_dir / cold_table / f"dt={ym}"
                part_dir.mkdir(parents=True, exist_ok=True)
                part_file = part_dir / "part.parquet"
                con.execute(
                    f"""
                    COPY (
                        SELECT * FROM bronze.brz_{cold_table}
                        WHERE strftime(created_at AT TIME ZONE 'UTC', '%Y-%m') = '{ym}'
                    ) TO '{part_file.as_posix()}' (FORMAT PARQUET, COMPRESSION ZSTD)
                    """
                )
                archive_entries.append(
                    {
                        "table": cold_table,
                        "partition": ym,
                        "rows": int(cnt),
                        "path": str(part_file.relative_to(archive_dir)),
                    }
                )
    finally:
        con.close()

    # Atomic swap into target DuckDB path
    tmp_backup = target_path.with_suffix(".duckdb.prev")
    if target_path.exists():
        shutil.copy2(target_path, tmp_backup)
    os.replace(staging_path, target_path)
    if tmp_backup.exists():
        tmp_backup.unlink()

    manifest = {
        "batch_id": batch_id,
        "loaded_at": loaded_at.isoformat(),
        "cutoff_days": 90,
        "entries": archive_entries,
    }
    (archive_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    return {
        "batch_id": batch_id,
        "loaded_at": loaded_at.isoformat(),
        "row_counts": row_counts,
        "total_rows": sum(row_counts.values()),
        "archive_entries": archive_entries,
        "duckdb_path": str(target_path),
    }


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

    print("Fetching 12 tables from Supabase admin_warehouse_export...")
    export = fetch_supabase_export(supabase_url, anon_key, admin_secret)
    summary = build_bronze_duckdb(export)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
