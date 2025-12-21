#!/bin/bash
# Quick deployment script for AI Domain Finder to GCP Cloud Run
# Prerequisites: gcloud CLI installed and authenticated

set -e

# Configuration
PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project)}"
REGION="${GCP_REGION:-us-central1}"

if [ -z "$PROJECT_ID" ]; then
  echo "❌ Error: No project ID set. Run: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

echo "🚀 Deploying AI Domain Finder to GCP Cloud Run"
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

# Build and push images using Cloud Build
echo "🔨 Building and deploying with Cloud Build..."
gcloud builds submit \
  --config=deploy/gcp/cloudbuild.yaml \
  --substitutions=_REGION=$REGION,_PROJECT_ID=$PROJECT_ID \
  .

# Get service URLs
echo ""
echo "✅ Deployment Complete!"
echo ""
echo "🌐 Service URLs:"

API_URL=$(gcloud run services describe ai-domain-finder-api --region=$REGION --format='value(status.url)' 2>/dev/null || echo "Not deployed yet")
FRONTEND_URL=$(gcloud run services describe ai-domain-finder-frontend --region=$REGION --format='value(status.url)' 2>/dev/null || echo "Not deployed yet")

echo "  API: $API_URL"
echo "  Frontend: $FRONTEND_URL"
echo ""
echo "📝 Remember to:"
echo "  1. Update GOOGLE_CALLBACK_URL in Secret Manager to: ${API_URL}/auth/google/callback"
echo "  2. Update FRONTEND_URL in Cloud Run API service to: $FRONTEND_URL"
echo "  3. Update Google OAuth console with the new callback URL"
