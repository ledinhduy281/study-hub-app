"""Unit tests for Zero-Cost DWH ingestion, PII stripping, and artifact chunking."""

from __future__ import annotations

import base64
import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ingest import (  # noqa: E402
    EXPECTED_TABLES,
    build_bronze_duckdb,
    extract_email_domain,
    hash_email,
    normalize_row,
    strip_pii,
)
from publish import split_base64_chunks  # noqa: E402


def test_strip_pii_profiles():
    row = {
        "id": "u1",
        "username": "duy",
        "email": "Duy.Le@Gmail.com",
        "password_hash": "super-secret",
        "role": "admin",
    }
    cleaned = strip_pii("profiles", row)
    assert "email" not in cleaned
    assert "password_hash" not in cleaned
    assert cleaned["email_domain"] == "gmail.com"
    assert cleaned["email_hash"] == hash_email("duy.le@gmail.com")
    assert len(cleaned["email_hash"]) == 12


def test_strip_pii_audit_logs():
    row = {
        "id": "a1",
        "actor_email": "Admin@StudyHub.Studio",
        "action": "test",
    }
    cleaned = strip_pii("audit_logs", row)
    assert "actor_email" not in cleaned
    assert cleaned["actor_email_hash"] == hash_email("admin@studyhub.studio")


def test_extract_email_domain_edge_cases():
    assert extract_email_domain("user@sub.example.com") == "sub.example.com"
    assert extract_email_domain("no-at-sign") is None
    assert extract_email_domain("") is None
    assert extract_email_domain(None) is None


def test_normalize_row_coerces_types():
    now = dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc)
    values = normalize_row(
        "study_hubs",
        {
            "id": "h1",
            "weekday_hours": "2.5",
            "is_public": "true",
            "start_date": "2027-01-01T00:00:00Z",
            "rest_ranges": [{"start": "2027-01-05"}],
        },
        now,
        "batch01",
    )
    assert values[0] == "h1"
    assert values[6] == dt.date(2027, 1, 1)
    assert values[7] == 2.5
    assert values[9] == '[{"start": "2027-01-05"}]'
    assert values[10] is True
    assert values[-1] == "batch01"


def test_build_bronze_duckdb_row_count_and_cold_archive(tmp_path: Path):
    export = {t: [] for t in EXPECTED_TABLES}
    export["profiles"] = [
        {"id": "u1", "username": "duy", "display_name": "Duy", "email": "duy@gmail.com", "role": "user", "status": "active", "created_at": "2026-09-01T00:00:00Z"}
    ]
    export["app_events"] = [
        {"id": "e-old", "event_name": "page_view", "created_at": "2026-08-01T00:00:00Z"},
        {"id": "e-new", "event_name": "page_view", "created_at": "2026-12-25T00:00:00Z"},
    ]

    summary = build_bronze_duckdb(
        export,
        loaded_at=dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc),
        batch_id="testbatch",
        staging_path=tmp_path / "staging.duckdb",
        target_path=tmp_path / "dwh.duckdb",
        bronze_dir=tmp_path / "bronze",
        archive_dir=tmp_path / "archive",
    )
    assert summary["row_counts"]["profiles"] == 1
    assert summary["row_counts"]["app_events"] == 2
    assert len(summary["archive_entries"]) == 1
    assert summary["archive_entries"][0]["partition"] == "2026-08"
    assert (tmp_path / "archive" / "app_events" / "dt=2026-08" / "part.parquet").exists()
    assert (tmp_path / "bronze" / "brz_profiles.parquet").exists()


def test_split_base64_chunks_roundtrip():
    raw = b"studyhub-duckdb-test-bytes" * 500
    chunks = split_base64_chunks(raw, chunk_size=1024)
    assert len(chunks) > 1
    reassembled = b"".join(base64.b64decode(c) for c in chunks)
    assert reassembled == raw
