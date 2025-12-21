# AI Domain Finder Makefile

# Colors for output
RED := \033[0;31m
GREEN := \033[0;32m
YELLOW := \033[1;33m
BLUE := \033[0;34m
CYAN := \033[0;36m
NC := \033[0m

# Configuration
PROJECT_ID ?= your-gcp-project-id
REGION ?= us-central1
REPO ?= ai-domain-finder
IMAGE_TAG ?= latest

# Docker image names
API_IMAGE = $(REGION)-docker.pkg.dev/$(PROJECT_ID)/$(REPO)/api:$(IMAGE_TAG)
WORKER_IMAGE = $(REGION)-docker.pkg.dev/$(PROJECT_ID)/$(REPO)/worker:$(IMAGE_TAG)
FRONTEND_IMAGE = $(REGION)-docker.pkg.dev/$(PROJECT_ID)/$(REPO)/frontend:$(IMAGE_TAG)

.PHONY: help install dev build test deploy clean bootstrap

help: ## Show this help message
	@echo ""
	@printf "$(BLUE)╔══════════════════════════════════════════════════════════╗$(NC)\n"
	@printf "$(BLUE)║$(NC)        $(GREEN)AI Domain Finder - Available Commands$(NC)            $(BLUE)║$(NC)\n"
	@printf "$(BLUE)╚══════════════════════════════════════════════════════════╝$(NC)\n"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

# ============================================================================
# Development
# ============================================================================

bootstrap: ## Bootstrap the project from fresh clone
	@./scripts/bootstrap.sh

install: ## Install all dependencies
	@pnpm install

dev: ## Run local development (API + Worker + Frontend)
	@printf "$(BLUE)ℹ$(NC)  Starting development servers...\n"
	@pnpm dev

dev-api: ## Run only the API server
	@printf "$(BLUE)ℹ$(NC)  Starting API server...\n"
	@pnpm dev:server

dev-worker: ## Run only the worker
	@printf "$(BLUE)ℹ$(NC)  Starting worker...\n"
	@pnpm dev:worker

dev-frontend: ## Run only the frontend
	@printf "$(BLUE)ℹ$(NC)  Starting frontend...\n"
	@pnpm dev:frontend

# ============================================================================
# Database
# ============================================================================

db-generate: ## Generate Prisma client
	@pnpm db:generate

db-migrate: ## Run Prisma migrations (development)
	@pnpm db:migrate

db-push: ## Push schema to database (no migration)
	@pnpm db:push

db-studio: ## Open Prisma Studio
	@pnpm db:studio

db-seed: ## Seed the database (if seed script exists)
	@pnpm --filter server exec prisma db seed

# ============================================================================
# Build
# ============================================================================

build: build-server build-frontend ## Build all projects

build-server: ## Build the server
	@pnpm build:server

build-frontend: ## Build the frontend
	@pnpm build:frontend

build-docker-api: ## Build API Docker image
	@docker build -t $(API_IMAGE) -f docker/Dockerfile.api .

build-docker-worker: ## Build Worker Docker image
	@docker build -t $(WORKER_IMAGE) -f docker/Dockerfile.worker .

build-docker-frontend: ## Build Frontend Docker image
	@docker build -t $(FRONTEND_IMAGE) -f docker/Dockerfile.frontend .

build-all: build-docker-api build-docker-worker build-docker-frontend ## Build all Docker images

# ============================================================================
# Docker Compose
# ============================================================================

docker-up: ## Start all services with docker-compose
	@docker-compose up -d

docker-down: ## Stop all services
	@docker-compose down

docker-logs: ## View docker-compose logs
	@docker-compose logs -f

docker-clean: ## Remove all containers and volumes
	@docker-compose down -v --rmi all

# ============================================================================
# GCP Deployment
# ============================================================================

gcp-setup: ## Run initial GCP setup (creates Cloud SQL, Redis, secrets)
	@./deploy/gcp/setup.sh

gcp-deploy: ## Deploy all services using Cloud Build
	@./deploy/gcp/deploy.sh

gcp-migrate: ## Run database migrations on GCP
	@./deploy/gcp/migrate.sh

gcp-auth: ## Configure Docker for GCP Artifact Registry
	@gcloud auth configure-docker $(REGION)-docker.pkg.dev

push-api: ## Push API image to Artifact Registry
	@docker push $(API_IMAGE)

push-worker: ## Push Worker image to Artifact Registry
	@docker push $(WORKER_IMAGE)

push-frontend: ## Push Frontend image to Artifact Registry
	@docker push $(FRONTEND_IMAGE)

push-all: push-api push-worker push-frontend ## Push all images to Artifact Registry

deploy-api: ## Deploy API to Cloud Run
	@gcloud run deploy ai-domain-finder-api \
		--image=$(API_IMAGE) \
		--platform=managed \
		--region=$(REGION) \
		--allow-unauthenticated \
		--memory=512Mi \
		--cpu=1 \
		--min-instances=0 \
		--max-instances=10 \
		--set-env-vars="NODE_ENV=production,PORT=8080"

deploy-worker: ## Deploy Worker to Cloud Run (always-on)
	@gcloud run deploy ai-domain-finder-worker \
		--image=$(WORKER_IMAGE) \
		--platform=managed \
		--region=$(REGION) \
		--no-allow-unauthenticated \
		--memory=1Gi \
		--cpu=1 \
		--min-instances=1 \
		--max-instances=3 \
		--no-cpu-throttling \
		--cpu-boost \
		--set-env-vars="NODE_ENV=production"

deploy-frontend: ## Deploy Frontend to Cloud Run
	@gcloud run deploy ai-domain-finder-frontend \
		--image=$(FRONTEND_IMAGE) \
		--platform=managed \
		--region=$(REGION) \
		--allow-unauthenticated \
		--memory=256Mi \
		--cpu=1 \
		--min-instances=0 \
		--max-instances=5

deploy-all: build-all push-all deploy-api deploy-worker deploy-frontend ## Build, push, and deploy everything

migrate-job: ## Run migrations via Cloud Run Job
	@gcloud run jobs create migrate-job \
		--image=$(API_IMAGE) \
		--region=$(REGION) \
		--command="pnpm" \
		--args="--filter,server,exec,prisma,migrate,deploy" \
		--execute-now

# ============================================================================
# Testing
# ============================================================================

test: ## Run all tests
	@pnpm test

test-watch: ## Run tests in watch mode
	@pnpm --filter server test:watch

test-coverage: ## Run tests with coverage
	@pnpm --filter server test:coverage

test-local: ## Run integration tests against local
	@printf "$(BLUE)ℹ$(NC)  Running integration tests against local environment...\n"
	@pnpm --filter server test -- --testPathPattern=integration

test-docker: ## Run integration tests against Docker
	@printf "$(BLUE)ℹ$(NC)  Running integration tests against Docker environment...\n"
	@TEST_URL=http://localhost:8080 pnpm --filter server test -- --testPathPattern=integration

test-gcp: ## Run integration tests against GCP
	@printf "$(BLUE)ℹ$(NC)  Running integration tests against GCP environment...\n"
	@TEST_URL=https://your-api-url pnpm --filter server test -- --testPathPattern=integration

# ============================================================================
# Logs
# ============================================================================

logs-api: ## Tail API logs from Cloud Logging
	@gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=ai-domain-finder-api" \
		--limit=100 \
		--format="table(timestamp,jsonPayload.message)" \
		--project=$(PROJECT_ID)

logs-worker: ## Tail Worker logs from Cloud Logging
	@gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=ai-domain-finder-worker" \
		--limit=100 \
		--format="table(timestamp,jsonPayload.message)" \
		--project=$(PROJECT_ID)

# ============================================================================
# Utilities
# ============================================================================

lint: ## Run linter
	@pnpm lint

typecheck: ## Run TypeScript type checking
	@pnpm --filter server typecheck

clean: ## Clean build artifacts and dependencies
	@bash -c '\
		source scripts/progress.sh; \
		multi_step_run "Workspace cleaned" \
			"Cleaning build artifacts:rm -rf server/dist frontend/dist" \
			"Cleaning dependencies:rm -rf node_modules server/node_modules frontend/node_modules" \
			"Cleaning caches:rm -rf .pnpm-store frontend/.vite server/coverage" \
			"Cleaning generated files:rm -rf node_modules/.prisma"'

format: ## Format code with Prettier
	@pnpm exec prettier --write "server/src/**/*.ts" "frontend/src/**/*.{ts,tsx}"
