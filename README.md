# AI Domain Finder

[![quality](https://github.com/ellyseum/ai-domain-finder/actions/workflows/quality.yml/badge.svg)](https://github.com/ellyseum/ai-domain-finder/actions/workflows/quality.yml)
[![License: MIT](https://img.shields.io/github/license/ellyseum/ai-domain-finder)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933)](.nvmrc)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)](server/tsconfig.json)

A web app that asks Google Gemini for business name ideas, checks whether the matching domain names are available with the `whois` command, and lists the results per job. It is an Express API, a pg-boss worker and a Preact front end, backed by PostgreSQL and Redis, with Docker Compose files and scripts for Google Cloud Run.

## Features

- Business name generation with Google Gemini
- Domain availability checks by WHOIS, with per-TLD response patterns
- Google sign-in (OAuth) and server-side sessions in Redis
- Background jobs through pg-boss on PostgreSQL
- CSV and PDF export of results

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

- Node.js 20+ and [pnpm](https://pnpm.io) 9 (the repo pins `pnpm@9.14.2`)
- PostgreSQL 16+
- Redis 7+
- The `whois` command line tool on the machine that runs the worker (the worker image installs it)
- A Google Cloud OAuth client and a Gemini API key

### Local Development

1. Clone the repository:
```bash
git clone https://github.com/ellyseum/ai-domain-finder.git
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

Docker Compose runs the API with `NODE_ENV=production` and requires `SESSION_SECRET` (for example `export SESSION_SECRET=$(openssl rand -base64 48)`). It reads `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY` and the other variables from the shell or a root `.env`. The compose frontend is served on <http://localhost>, so set `FRONTEND_URL=http://localhost` there.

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
| `SESSION_SECRET` | Session encryption secret (32+ chars). The API refuses to start with `NODE_ENV=production` when it is unset; otherwise it falls back to an insecure development default | Yes in production |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Yes |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Yes |
| `GOOGLE_CALLBACK_URL` | OAuth callback URL | Yes |
| `GEMINI_API_KEY` | Google Gemini API key | Yes |
| `FRONTEND_URL` | Frontend URL for CORS | Yes |
| `NODE_ENV` | Environment (development/production) | No |
| `LOG_LEVEL` | Logging level (debug/info/warn/error) | No |

### Setting up Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com) and select or create a project
2. Go to Credentials -> Create Credentials -> OAuth Client ID
3. Configure the consent screen
4. Add authorized redirect URIs:
   - Development: `http://localhost:8080/auth/google/callback`
   - Production: `https://your-api-domain/auth/google/callback`

### Setting up Gemini API

1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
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
# Unit tests (mocked; no database or network needed)
make test

# Unit tests with coverage
make test-coverage

# Integration tests: they call a running API, which needs PostgreSQL and Redis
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

## Notes

- `make test` runs the Jest unit tests under `server/test/unit` (`pnpm test`); they mock Prisma, Gemini and `whois`. The integration tests need a running API, PostgreSQL and Redis and are not run in CI. CI runs the server type check, the build and the unit tests.
- The GCP scripts under `deploy/gcp/` have not been run against a project. `cloudbuild.yaml` pushes to `gcr.io`, while the Makefile and `migrate.sh` use Artifact Registry, so pick one path before deploying. Reaching Cloud SQL from a workstation needs Google's Cloud SQL Auth Proxy, which is not vendored here.
- `docs/` holds the TLD lists used to build the WHOIS patterns (`scripts/build-whois-patterns.js`); `docs/godaddy-domains.json` is a list of TLD names and URLs taken from GoDaddy's site.

---

This repository does not accept outside contributions; issues are welcome.

Author: [Jocelyn Ellyse](https://github.com/ellyseum). Licensed under the MIT License; see [LICENSE](LICENSE).
