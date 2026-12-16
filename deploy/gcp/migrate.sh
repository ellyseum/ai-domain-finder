#!/bin/bash
# Database migration script for GCP deployment
# Run this after initial setup or when schema changes

set -e

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project)}"
REGION="${GCP_REGION:-us-central1}"

echo "🗄️ Running database migrations..."

# Option 1: Run migrations via Cloud Run Job
gcloud run jobs create ai-domain-finder-migrate \
  --image=us-central1-docker.pkg.dev/${PROJECT_ID}/ai-domain-finder/ai-domain-finder-api:latest \
  --region=$REGION \
  --set-secrets=DATABASE_URL=DATABASE_URL:latest \
  --vpc-connector=ai-domain-finder-connector \
  --add-cloudsql-instances=${PROJECT_ID}:${REGION}:ai-domain-finder-db \
  --command="npx" \
  --args="prisma,migrate,deploy" \
  --max-retries=1 \
  --task-timeout=300 2>/dev/null || \
gcloud run jobs update ai-domain-finder-migrate \
  --image=us-central1-docker.pkg.dev/${PROJECT_ID}/ai-domain-finder/ai-domain-finder-api:latest \
  --region=$REGION \
  --set-secrets=DATABASE_URL=DATABASE_URL:latest \
  --vpc-connector=ai-domain-finder-connector \
  --add-cloudsql-instances=${PROJECT_ID}:${REGION}:ai-domain-finder-db

# Execute the migration job
gcloud run jobs execute ai-domain-finder-migrate --region=$REGION --wait

echo "✅ Migrations complete!"
