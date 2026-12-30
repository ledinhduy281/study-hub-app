#!/usr/bin/env bash
set -euo pipefail

PROJECT="erudite-skill-273102"
REGION="us-central1"
BUCKET="gs://studyhub-lake-erudite-skill-273102"
export CLOUDSDK_CORE_DISABLE_PROMPTS=1
export CLOUDSDK_METRICS_ENVIRONMENT="${CLOUDSDK_METRICS_ENVIRONMENT:+$CLOUDSDK_METRICS_ENVIRONMENT }datacloud.antigravity"

echo "⚠️  CẢNH BÁO: Script này sẽ XÓA VĨNH VIỄN toàn bộ tài nguyên GCP của Study Hub Admin:"
echo "  - Cloud Scheduler: studyhub-elt-schedule"
echo "  - Cloud Run Service: studyhub-admin-api"
echo "  - Cloud Run Job: studyhub-elt-ingest"
echo "  - Dataform Repo: studyhub-warehouse"
echo "  - Artifact Registry: studyhub-repo"
echo "  - GCS Bucket: ${BUCKET}"
echo "  - BigQuery Datasets (tuỳ chọn): studyhub_raw, studyhub_staging, studyhub_marts"
echo "  (KHÔNG động tới dataset cũ raw, staging, marts, ml)"
echo ""
read -r -p "Nhập đúng DELETE-STUDYHUB-GCP để xác nhận: " CONFIRM
if [[ "${CONFIRM}" != "DELETE-STUDYHUB-GCP" ]]; then
  echo "Đã huỷ."
  exit 0
fi

gcloud scheduler jobs delete studyhub-elt-schedule --location="$REGION" --project="$PROJECT" --quiet || true
gcloud logging metrics delete studyhub_elt_failure_count --project="$PROJECT" --quiet || true
gcloud logging metrics delete studyhub_admin_5xx_count --project="$PROJECT" --quiet || true
gcloud logging sinks update _Default --project="$PROJECT" --remove-exclusions=studyhub-drop-health-chatter --quiet 2>/dev/null || true
gcloud run services delete studyhub-admin-api --region="$REGION" --project="$PROJECT" --quiet || true
gcloud run jobs delete studyhub-elt-ingest --region="$REGION" --project="$PROJECT" --quiet || true
gcloud dataform repositories delete studyhub-warehouse --location="$REGION" --project="$PROJECT" --force --quiet 2>/dev/null || true
gcloud artifacts repositories delete studyhub-repo --location="$REGION" --project="$PROJECT" --quiet || true
gcloud storage rm -r "$BUCKET" --quiet || true

read -r -p "Xoá luôn 3 BigQuery datasets studyhub_raw / studyhub_staging / studyhub_marts? (yes/no): " DROP_BQ
if [[ "${DROP_BQ}" == "yes" ]]; then
  for ds in studyhub_raw studyhub_staging studyhub_marts; do
    bq rm -r -f -d "${PROJECT}:${ds}" || true
  done
fi

echo "✅ Đã dọn sạch toàn bộ tài nguyên Study Hub trên GCP."
