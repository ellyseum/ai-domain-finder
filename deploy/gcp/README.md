# Deploying AI Domain Finder to Google Cloud Platform

This guide covers deploying the application to GCP using Cloud Run (serverless containers).

## Architecture

```
                    ┌─────────────────┐
                    │  Cloud Load     │
                    │  Balancer       │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              │              │              │
              ▼              ▼              ▼
       ┌──────────┐   ┌──────────┐   ┌──────────┐
       │ Frontend │   │   API    │   │  Worker  │
       │(Cloud Run│   │(Cloud Run│   │(Cloud Run│
       │  nginx)  │   │  Node.js)│   │  Node.js)│
       └──────────┘   └────┬─────┘   └────┬─────┘
                           │              │
                    ┌──────┴──────────────┴──────┐
                    │     VPC Connector          │
                    └──────┬──────────────┬──────┘
                           │              │
                    ┌──────▼──────┐ ┌─────▼──────┐
                    │ Cloud SQL   │ │ Memorystore│
                    │ PostgreSQL  │ │   Redis    │
                    └─────────────┘ └────────────┘
```

## Prerequisites

1. **GCP Account** with billing enabled
2. **gcloud CLI** installed and authenticated
3. **Project** created in GCP Console

```bash
# Install gcloud CLI (if not installed)
curl https://sdk.cloud.google.com | bash
exec -l $SHELL

# Authenticate
gcloud auth login
gcloud auth application-default login

# Set your project
gcloud config set project YOUR_PROJECT_ID
```

## Deployment Steps

### 1. Initial Setup (One-time)

Run the setup script to create all GCP resources:

```bash
export GCP_PROJECT_ID=your-project-id
export GCP_REGION=us-central1  # or your preferred region

chmod +x deploy/gcp/setup.sh
./deploy/gcp/setup.sh
```

This creates:
- Cloud SQL PostgreSQL instance
- Memorystore Redis instance
- VPC connector for private networking
- Secret Manager secrets

### 2. Configure Secrets

Add your API keys to Secret Manager:

```bash
# Google OAuth credentials
echo -n 'YOUR_GOOGLE_CLIENT_ID' | gcloud secrets create GOOGLE_CLIENT_ID --data-file=-
echo -n 'YOUR_GOOGLE_CLIENT_SECRET' | gcloud secrets create GOOGLE_CLIENT_SECRET --data-file=-

# Gemini API key
echo -n 'YOUR_GEMINI_API_KEY' | gcloud secrets create GEMINI_API_KEY --data-file=-

# Frontend and callback URLs (update after first deployment)
echo -n 'https://your-frontend-url' | gcloud secrets create FRONTEND_URL --data-file=-
echo -n 'https://your-api-url/auth/google/callback' | gcloud secrets create GOOGLE_CALLBACK_URL --data-file=-
```

### 3. Deploy Application

```bash
chmod +x deploy/gcp/deploy.sh
./deploy/gcp/deploy.sh
```

### 4. Run Database Migrations

```bash
chmod +x deploy/gcp/migrate.sh
./deploy/gcp/migrate.sh
```

### 5. Update OAuth Callback

After deployment, update your Google OAuth settings:

1. Go to [Google Cloud Console > APIs & Services > Credentials](https://console.cloud.google.com/apis/credentials)
2. Edit your OAuth 2.0 Client ID
3. Add the new callback URL: `https://ai-domain-finder-api-xxxxx-xx.a.run.app/auth/google/callback`

Also update the Secret Manager values:
```bash
# Get your actual URLs
API_URL=$(gcloud run services describe ai-domain-finder-api --region=us-central1 --format='value(status.url)')
FRONTEND_URL=$(gcloud run services describe ai-domain-finder-frontend --region=us-central1 --format='value(status.url)')

# Update secrets
echo -n "$FRONTEND_URL" | gcloud secrets versions add FRONTEND_URL --data-file=-
echo -n "${API_URL}/auth/google/callback" | gcloud secrets versions add GOOGLE_CALLBACK_URL --data-file=-
```

## Cost Estimation

| Service | Configuration | Estimated Monthly Cost |
|---------|--------------|----------------------|
| Cloud Run (API) | 0-10 instances, 512Mi | $0-50 |
| Cloud Run (Worker) | 1-3 instances, 512Mi | $10-30 |
| Cloud Run (Frontend) | 0-10 instances, 256Mi | $0-20 |
| Cloud SQL | db-f1-micro | ~$10 |
| Memorystore Redis | 1GB Basic | ~$35 |
| VPC Connector | 2-10 instances | ~$20 |
| **Total** | | **~$75-165/month** |

> 💡 **Cost Optimization Tips:**
> - Use Cloud SQL db-f1-micro for development/low traffic
> - Set min-instances=0 for API and Frontend (cold starts ~2-5s)
> - Consider using Cloud Run Jobs for worker instead of always-on

## Custom Domain Setup

1. **Reserve a static IP** (for load balancer):
```bash
gcloud compute addresses create ai-domain-finder-ip --global
```

2. **Create a managed SSL certificate**:
```bash
gcloud compute ssl-certificates create ai-domain-finder-cert \
  --domains=yourdomain.com,api.yourdomain.com
```

3. **Set up Cloud Load Balancer** with URL mapping:
   - `yourdomain.com` → Frontend Cloud Run
   - `api.yourdomain.com` → API Cloud Run

4. **Update DNS** to point to the static IP

## Monitoring & Logging

### View Logs
```bash
# API logs
gcloud run services logs read ai-domain-finder-api --region=us-central1

# Worker logs
gcloud run services logs read ai-domain-finder-worker --region=us-central1

# Stream logs in real-time
gcloud run services logs tail ai-domain-finder-api --region=us-central1
```

### Set up Alerts
```bash
# Create alert for high error rate
gcloud alpha monitoring policies create \
  --display-name="AI Domain Finder Error Rate" \
  --condition-display-name="Error rate > 1%" \
  --condition-filter='resource.type="cloud_run_revision" AND metric.type="run.googleapis.com/request_count" AND metric.labels.response_code_class="5xx"'
```

## Troubleshooting

### Worker not processing jobs
The worker needs to stay running to poll pg-boss. Ensure:
- `min-instances=1` is set
- `--no-cpu-throttling` flag is used
- VPC connector is properly configured

### Database connection issues
```bash
# Check Cloud SQL status
gcloud sql instances describe ai-domain-finder-db

# Check VPC connector
gcloud compute networks vpc-access connectors describe ai-domain-finder-connector --region=us-central1
```

### Secret access denied
```bash
# Grant access to Cloud Run service account
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding SECRET_NAME \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

## Cleanup

To delete all resources:

```bash
# Delete Cloud Run services
gcloud run services delete ai-domain-finder-api --region=us-central1 --quiet
gcloud run services delete ai-domain-finder-worker --region=us-central1 --quiet
gcloud run services delete ai-domain-finder-frontend --region=us-central1 --quiet

# Delete Cloud SQL (WARNING: This deletes all data!)
gcloud sql instances delete ai-domain-finder-db --quiet

# Delete Redis
gcloud redis instances delete ai-domain-finder-redis --region=us-central1 --quiet

# Delete VPC connector
gcloud compute networks vpc-access connectors delete ai-domain-finder-connector --region=us-central1 --quiet

# Delete secrets
for secret in DATABASE_URL REDIS_URL SESSION_SECRET GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET GEMINI_API_KEY FRONTEND_URL GOOGLE_CALLBACK_URL; do
  gcloud secrets delete $secret --quiet 2>/dev/null || true
done

# Delete container images
gcloud container images delete gcr.io/$PROJECT_ID/ai-domain-finder-api --quiet --force-delete-tags
gcloud container images delete gcr.io/$PROJECT_ID/ai-domain-finder-worker --quiet --force-delete-tags
gcloud container images delete gcr.io/$PROJECT_ID/ai-domain-finder-frontend --quiet --force-delete-tags
```
