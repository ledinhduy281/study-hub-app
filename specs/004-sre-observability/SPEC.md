# Spec 004 — SRE Observability, SLOs, Error Budget & Architecture Diagram

**Status:** Approved for implementation  
**Feature ID:** `004-sre-observability`  
**Constraint:** **\$0/mo extra cost** — Always-Free GCP Cloud Logging (`< 50 GiB/mo` via exclusion filter), Cloud Logging log-based metrics, Supabase Postgres SLI samples, and BigQuery Gold marts (`studyhub_marts`).

## 1. Service Level Objectives (SLOs) — 30-Day Window
| SLO | Target | SLI Source |
| :--- | :--- | :--- |
| **Availability** | `>= 99.5%` | Non-5xx HTTP probes & API responses (`sre_http_metrics` / `mart_sre_golden_signals`) |
| **API Latency (p95)** | `<= 400 ms` | `PERCENTILE_CONT` / `APPROX_QUANTILES(latency_ms, 100)[OFFSET(95)]` |
| **ELT Freshness** | `<= 6 hours` | Age of `last_sync_at` from `studyhub-elt-schedule` (`0 */6 * * *`) |
| **Data Quality** | `100% pass` | Dataform assertions (`assert_dim_users_unique_pk`, `assert_fact_tasks_valid_bounds`) |

## 2. Error Budget & Multi-Window Burn-Rate Alerting
- **Error Budget (Availability 99.5%):** `0.5%` allowed error ratio over 30 days.
- **Fast Burn (`14.4x` over 1h window):** `PAGE_CRITICAL` (consumes ~2% monthly budget in 1 hour).
- **Sustained Burn (`6.0x` over 6h window):** `PAGE_URGENT`.
- **Release Gate:** `FREEZE_FEATURE_RELEASES` when remaining 30-day error budget `<= 0%`; otherwise `ALLOW_RELEASES`.

## 3. FinOps Cloud Logging Guardrails
- Exclusion filter `studyhub-drop-health-chatter` on `_Default` sink drops noisy `200 OK` `/health` probes before ingestion to stay well inside the **50 GiB/mo Always-Free** quota.
- Log-based counter metrics:
  - `studyhub_elt_failure_count`
  - `studyhub_admin_5xx_count`

## 4. Actionable Runbooks
- **RB-01 (High 5xx / Availability Burn):** Inspect `studyhub_admin_5xx_count` logs, verify Supabase status & `NEXT_PUBLIC_SITE_URL`, rollback Vercel deployment if regression started after latest push.
- **RB-02 (ELT Lag > 6h or Failed):** Inspect `studyhub-elt-ingest` execution logs & `studyhub_elt_failure_count`, verify GCP Kill Switch (`enabled=true` and date `< 2027-01-26`), trigger **Sync Now** from `/admin`.
- **RB-03 (Trial Cutoff / Cost Kill Switch):** Toggle **GCP Kill Switch OFF** in `/admin` → **GCP & Kill Switch** to pause `studyhub-elt-schedule` immediately; run `gcp/scripts/teardown-gcp.sh` after `2027-01-26` to delete all `studyhub*` resources.

## 5. Reference Architecture Diagram
- Published at `/architecture-diagram.html` (embedded directly inside `/admin` → **SRE & Architecture** tab and saved to `docs/studyhub-gcp-sre-architecture.html`).
- Follows the exact Google Cloud Platform reference architecture visual grammar (`#f8f9fa` canvas, `#ebe6f4` lavender zones, `#e1f3fe` service boxes, `#e6f4ea` SRE control plane, hexagonal GCP icons, animated dashed flow arrows with Play/Pause toggle).
