# Study Hub Studio — Zero-Cost Serverless DWH

Modeled after the strongest engineering practices from `tunguyenn99/zero-cost-enterprise-dwh`, adapted for 24/7 $0/month availability on Study Hub Studio after the `2027-01-26` GCP Free Trial cutoff.

## Architecture
- **Extract (`ingest.py`)**: Calls Supabase `admin_warehouse_export` RPC (12 tables), strips PII at Bronze (`email` → `email_domain` + `email_hash`, `actor_email` → `actor_email_hash`), enforces row-count checks, writes compressed Bronze Parquet + cold archive Parquet (>90d), and atomically swaps `data/studyhub_dwh.duckdb`.
- **Transform & Test (`dbt/`)**: `dbt-core` + `dbt-duckdb` Medallion architecture:
  - `bronze.brz_*`: 12 typed raw tables (no raw PII)
  - `silver.slv_*`: 5 clean & denormalized One Big Table (OBT) views
  - `gold.mart_*`: 8 business & SRE marts (including Cohort Retention, RFM Learner Segments, ABC Pareto Categories, Quiz Mastery, and Cross-Mart Reconciliation Audit)
  - `dbt/tests/`: 4 singular reconciliation, bounds, and zero-PII tests
- **Publish (`publish.py`)**: Compresses `studyhub_dwh.duckdb` into gzipped base64 chunks (≤650 KB each) and uploads atomically with `dashboard_snapshot`, `sql_schema`, and `dbt_lineage` JSON artifacts into Supabase `app_auth.dwh_artifacts` (private, gated by `ADMIN_INTERNAL_SECRET`).
- **Verify (`verify.py`)**: Validates Bronze ↔ Silver ↔ Gold reconciliation and checks KPI parity against GCP BigQuery during Dual-Run.

## Local Run
```bash
cd dwh
make install
SUPABASE_URL=... SUPABASE_ANON_KEY=... ADMIN_INTERNAL_SECRET=... make run
```

## Automated Schedule
`.github/workflows/dwh-elt.yml` runs every 6 hours (`15 */6 * * *`) on GitHub Actions free tier and supports manual `workflow_dispatch`.
