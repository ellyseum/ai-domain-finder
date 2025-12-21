# AI Domain Finder

AI-powered business name generator with domain availability checking.

## Features

- 🤖 AI-powered business name generation using Google Gemini
- 🔍 Instant domain availability checking via WHOIS
- 🔐 Google SSO authentication
- 📊 Job queue for background processing
- 📁 Export results to CSV or PDF
- 🚀 Cloud-native architecture (Google Cloud Run)

## Architecture

```
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│    Frontend     │      │    API Server   │      │  Worker Service │
│  (Cloud Run)    │────▶│  (Cloud Run)    │      │  (Cloud Run)    │
│   NGINX/Preact  │      │    Express      │      │   pg-boss       │
└─────────────────┘      └────────┬────────┘      └────────┬────────┘
                                  │                        │
                                  │ Prisma                 │ pg-boss
                                  ▼                        ▼
                         ┌─────────────────────────────────────────┐
                         │         Cloud SQL (PostgreSQL)          │
                         └─────────────────────────────────────────┘
                                           │
                         ┌─────────────────┴─────────────────┐
                         │       Cloud Memorystore (Redis)   │
                         │        (Rate Limit Store)         │
                         └───────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+
- Google Cloud account (for OAuth and Gemini API)

### Local Development

1. Clone the repository:
```bash
git clone https://github.com/your-repo/ai-domain-finder.git
cd ai-domain-finder
```

2. Copy environment file and configure:
```bash
cp .env.example .env
# Edit .env with your credentials
```

3. Install dependencies:
```bash
make install
```

4. Set up the database:
```bash
make db-migrate
```

5. Start development servers:
```bash
make dev
```

The application will be available at:
- Frontend: http://localhost:5173
- API: http://localhost:8080

### Docker Development

```bash
# Start all services
make docker-up

# View logs
make docker-logs

# Stop services
make docker-down
```

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `REDIS_URL` | Redis connection string | Yes |
| `SESSION_SECRET` | Session encryption secret (32+ chars) | Yes |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Yes |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Yes |
| `GOOGLE_CALLBACK_URL` | OAuth callback URL | Yes |
| `GEMINI_API_KEY` | Google Gemini API key | Yes |
| `FRONTEND_URL` | Frontend URL for CORS | Yes |
| `NODE_ENV` | Environment (development/production) | No |
| `LOG_LEVEL` | Logging level (debug/info/warn/error) | No |

### Setting up Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project or select existing
3. Enable the Google+ API
4. Go to Credentials → Create Credentials → OAuth Client ID
5. Configure consent screen
6. Add authorized redirect URIs:
   - Development: `http://localhost:8080/auth/google/callback`
   - Production: `https://your-api-domain/auth/google/callback`

### Setting up Gemini API

1. Go to [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Create an API key
3. Add to your `.env` file

## Deployment

### Google Cloud Run

1. Configure GCP project:
```bash
export PROJECT_ID=your-project-id
export REGION=us-central1
```

2. Authenticate and configure Docker:
```bash
gcloud auth login
make gcp-auth
```

3. Create required infrastructure:
   - Cloud SQL (PostgreSQL)
   - Cloud Memorystore (Redis)
   - Secret Manager entries

4. Deploy all services:
```bash
make deploy-all
```

### Individual Deployments

```bash
make deploy-api      # Deploy API server
make deploy-worker   # Deploy worker service
make deploy-frontend # Deploy frontend
```

## Testing

```bash
# Run all tests
make test

# Run with coverage
make test-coverage

# Run integration tests
make test-local    # Against local
make test-docker   # Against Docker
make test-gcp      # Against GCP
```

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/auth/google` | Initiate Google OAuth |
| GET | `/auth/google/callback` | OAuth callback |
| GET | `/auth/status` | Check auth status |
| GET | `/auth/me` | Get current user |
| POST | `/auth/logout` | Logout |

### Jobs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/jobs` | List user's jobs |
| POST | `/api/jobs` | Create new job |
| GET | `/api/jobs/:id` | Get job details |
| DELETE | `/api/jobs/:id` | Delete job |

### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |

## Project Structure

```
ai-domain-finder/
├── server/               # Backend API & Worker
│   ├── src/
│   │   ├── config/       # Configuration (passport, etc.)
│   │   ├── lib/          # Shared libraries
│   │   ├── middleware/   # Express middleware
│   │   ├── routes/       # API routes
│   │   ├── index.ts      # API entry point
│   │   └── worker.ts     # Worker entry point
│   ├── prompts/          # LLM prompts
│   └── test/             # Tests
├── frontend/             # Preact frontend
│   └── src/
│       ├── components/   # UI components
│       └── utils/        # Utilities
├── prisma/               # Database schema
├── docker/               # Dockerfiles
├── nginx/                # NGINX config
└── Makefile              # Build automation
```

## License

MIT License - see LICENSE file for details.
