#!/bin/bash
# GCP Setup Script for AI Domain Finder
# Run this script to set up all GCP resources

set -e

# Configuration - Update these values
PROJECT_ID="${GCP_PROJECT_ID:-your-project-id}"
REGION="${GCP_REGION:-us-central1}"
DB_INSTANCE_NAME="ai-domain-finder-db"
REDIS_INSTANCE_NAME="ai-domain-finder-redis"
VPC_CONNECTOR_NAME="ai-domain-finder-connector"

echo "🚀 Setting up AI Domain Finder on GCP"
echo "Project: $PROJECT_ID"
echo "Region: $REGION"
echo ""

# Set project
gcloud config set project $PROJECT_ID

# Enable required APIs
echo "📦 Enabling required APIs..."
gcloud services enable \
  cloudbuild.googleapis.com \
  run.googleapis.com \
  sqladmin.googleapis.com \
  redis.googleapis.com \
  secretmanager.googleapis.com \
  vpcaccess.googleapis.com \
  compute.googleapis.com \
  containerregistry.googleapis.com

# Create VPC network (if not exists)
echo "🌐 Setting up VPC..."
gcloud compute networks create default --subnet-mode=auto 2>/dev/null || echo "VPC already exists"

# Create Serverless VPC Access connector
echo "🔌 Creating VPC connector..."
gcloud compute networks vpc-access connectors create $VPC_CONNECTOR_NAME \
  --region=$REGION \
  --network=default \
  --range=10.8.0.0/28 \
  --min-instances=2 \
  --max-instances=10 2>/dev/null || echo "VPC connector already exists"

# Create Cloud SQL PostgreSQL instance
echo "🐘 Creating Cloud SQL PostgreSQL instance..."
gcloud sql instances create $DB_INSTANCE_NAME \
  --database-version=POSTGRES_16 \
  --tier=db-f1-micro \
  --region=$REGION \
  --storage-type=SSD \
  --storage-size=10GB \
  --storage-auto-increase \
  --backup-start-time=04:00 \
  --enable-point-in-time-recovery \
  --maintenance-window-day=SUN \
  --maintenance-window-hour=05 \
  --availability-type=zonal \
  --network=default \
  --no-assign-ip 2>/dev/null || echo "SQL instance already exists"

# Create database
echo "📊 Creating database..."
gcloud sql databases create ai_domain_finder \
  --instance=$DB_INSTANCE_NAME 2>/dev/null || echo "Database already exists"

# Generate and set database password
DB_PASSWORD=$(openssl rand -base64 32)
gcloud sql users set-password postgres \
  --instance=$DB_INSTANCE_NAME \
  --password=$DB_PASSWORD

# Get Cloud SQL connection name
SQL_CONNECTION_NAME=$(gcloud sql instances describe $DB_INSTANCE_NAME --format='value(connectionName)')

# Create Memorystore Redis instance
echo "🔴 Creating Memorystore Redis instance..."
gcloud redis instances create $REDIS_INSTANCE_NAME \
  --size=1 \
  --region=$REGION \
  --redis-version=redis_7_0 \
  --network=default \
  --tier=basic 2>/dev/null || echo "Redis instance already exists"

# Get Redis host and port
REDIS_HOST=$(gcloud redis instances describe $REDIS_INSTANCE_NAME --region=$REGION --format='value(host)')
REDIS_PORT=$(gcloud redis instances describe $REDIS_INSTANCE_NAME --region=$REGION --format='value(port)')

echo ""
echo "🔐 Creating secrets in Secret Manager..."

# Create secrets (you'll need to update these with actual values)
create_secret() {
  local name=$1
  local value=$2
  echo "$value" | gcloud secrets create $name --data-file=- 2>/dev/null || \
  echo "$value" | gcloud secrets versions add $name --data-file=-
}

# Database URL
DATABASE_URL="postgresql://postgres:${DB_PASSWORD}@/${DB_INSTANCE_NAME}?host=/cloudsql/${SQL_CONNECTION_NAME}"
create_secret "DATABASE_URL" "$DATABASE_URL"

# Redis URL
REDIS_URL="redis://${REDIS_HOST}:${REDIS_PORT}"
create_secret "REDIS_URL" "$REDIS_URL"

# Session secret (generate a new one)
SESSION_SECRET=$(openssl rand -base64 64)
create_secret "SESSION_SECRET" "$SESSION_SECRET"

echo ""
echo "⚠️  You need to create these secrets manually with your actual values:"
echo ""
echo "  gcloud secrets create GOOGLE_CLIENT_ID --data-file=-"
echo "  gcloud secrets create GOOGLE_CLIENT_SECRET --data-file=-"
echo "  gcloud secrets create GEMINI_API_KEY --data-file=-"
echo ""
echo "Example:"
echo "  echo 'your-google-client-id' | gcloud secrets create GOOGLE_CLIENT_ID --data-file=-"
echo ""

# Grant Cloud Run service account access to secrets
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
CLOUD_RUN_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

echo "🔑 Granting Secret Manager access to Cloud Run..."
for secret in DATABASE_URL REDIS_URL SESSION_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GEMINI_API_KEY; do
  gcloud secrets add-iam-policy-binding $secret \
    --member="serviceAccount:${CLOUD_RUN_SA}" \
    --role="roles/secretmanager.secretAccessor" 2>/dev/null || true
done

# Grant Cloud SQL Client role
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:${CLOUD_RUN_SA}" \
  --role="roles/cloudsql.client"

echo ""
echo "✅ GCP Setup Complete!"
echo ""
echo "📋 Summary:"
echo "  - Cloud SQL Instance: $DB_INSTANCE_NAME"
echo "  - Redis Instance: $REDIS_INSTANCE_NAME"
echo "  - VPC Connector: $VPC_CONNECTOR_NAME"
echo "  - Connection Name: $SQL_CONNECTION_NAME"
echo ""
echo "📝 Next Steps:"
echo "  1. Add your Google OAuth and Gemini API keys to Secret Manager"
echo "  2. Run database migrations:"
echo "     gcloud run jobs execute ai-domain-finder-migrate --region=$REGION"
echo "  3. Deploy the application:"
echo "     gcloud builds submit --config=deploy/gcp/cloudbuild.yaml"
echo ""
echo "🌐 After deployment, update your Google OAuth callback URL to:"
echo "  https://ai-domain-finder-api-xxxxx-xx.a.run.app/auth/google/callback"
