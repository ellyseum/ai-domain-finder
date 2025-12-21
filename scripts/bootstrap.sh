#!/usr/bin/env bash
#
# AI Domain Finder - Bootstrap Script
# This script sets up the project from a fresh clone.
#
# Usage: ./scripts/bootstrap.sh
#

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${BLUE}ℹ${NC}  $1"
}

log_success() {
    echo -e "${GREEN}✔${NC}  $1"
}

log_warning() {
    echo -e "${YELLOW}⚠${NC}  $1"
}

log_error() {
    echo -e "${RED}✖${NC}  $1"
}

log_step() {
    echo -e "\n${BLUE}==>${NC} ${1}"
}

# Check if a command exists
command_exists() {
    command -v "$1" &> /dev/null
}

# Get the project root directory
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║${NC}        ${GREEN}AI Domain Finder - Project Bootstrap${NC}              ${BLUE}║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""

# -----------------------------------------------------------------------------
# Step 1: Check prerequisites
# -----------------------------------------------------------------------------
log_step "Checking prerequisites..."

# Check Node.js
if ! command_exists node; then
    log_error "Node.js is not installed. Please install Node.js 20+ and try again."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    log_error "Node.js 20+ is required. Current version: $(node -v)"
    exit 1
fi
log_success "Node.js $(node -v) detected"

# Check pnpm
if ! command_exists pnpm; then
    log_warning "pnpm is not installed. Installing pnpm..."
    npm install -g pnpm
    if ! command_exists pnpm; then
        log_error "Failed to install pnpm. Please install it manually: npm install -g pnpm"
        exit 1
    fi
fi
log_success "pnpm $(pnpm -v) detected"

# Check for optional tools
if command_exists docker; then
    log_success "Docker detected (optional)"
else
    log_warning "Docker not found (optional - needed for containerized development)"
fi

if command_exists psql; then
    log_success "PostgreSQL client detected (optional)"
else
    log_warning "PostgreSQL client not found (optional - needed for local database)"
fi

# -----------------------------------------------------------------------------
# Step 2: Set up environment file
# -----------------------------------------------------------------------------
log_step "Setting up environment configuration..."

if [ -f .env ]; then
    log_warning ".env file already exists - skipping creation"
    log_info "To reset, delete .env and run bootstrap again"
else
    if [ -f .env.example ]; then
        cp .env.example .env
        log_success "Created .env from .env.example"
        log_warning "Please edit .env and configure your credentials before running the app"
    else
        log_error ".env.example not found - cannot create .env file"
        exit 1
    fi
fi

# -----------------------------------------------------------------------------
# Step 3: Install all dependencies with pnpm
# -----------------------------------------------------------------------------
log_step "Installing dependencies..."

pnpm install
log_success "All dependencies installed"

# -----------------------------------------------------------------------------
# Step 4: Generate Prisma client
# -----------------------------------------------------------------------------
log_step "Generating Prisma client..."

cd "$PROJECT_ROOT"
pnpm exec prisma generate --schema=prisma/schema.prisma
log_success "Prisma client generated"

# -----------------------------------------------------------------------------
# Step 5: Verify installation
# -----------------------------------------------------------------------------
log_step "Verifying installation..."

ERRORS=0

# Check if key files exist
if [ ! -d "node_modules" ]; then
    log_error "Root node_modules not found"
    ERRORS=$((ERRORS + 1))
fi

if [ ! -d "server/node_modules" ]; then
    log_error "Server node_modules not found"
    ERRORS=$((ERRORS + 1))
fi

if [ ! -d "frontend/node_modules" ]; then
    log_error "Frontend node_modules not found"
    ERRORS=$((ERRORS + 1))
fi

# Check for Prisma client in pnpm store location
if [ ! -d "node_modules/.pnpm/@prisma+client@5.22.0_prisma@5.22.0/node_modules/@prisma/client" ] && [ ! -d "node_modules/.prisma" ]; then
    log_error "Prisma client not generated"
    ERRORS=$((ERRORS + 1))
fi

if [ $ERRORS -gt 0 ]; then
    log_error "Bootstrap completed with $ERRORS error(s)"
    exit 1
fi

log_success "All components verified"

# -----------------------------------------------------------------------------
# Complete
# -----------------------------------------------------------------------------
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║${NC}              ${GREEN}Bootstrap Complete!${NC}                         ${GREEN}║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "Next steps:"
echo -e ""
echo -e "  ${YELLOW}1.${NC} Configure your credentials in ${BLUE}.env${NC}"
echo -e "     - GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (Google OAuth)"
echo -e "     - GEMINI_API_KEY (Google AI)"
echo -e "     - DATABASE_URL (PostgreSQL connection)"
echo -e "     - REDIS_URL (Redis connection)"
echo -e ""
echo -e "  ${YELLOW}2.${NC} Start the database (choose one):"
echo -e "     ${BLUE}docker-compose up -d postgres redis${NC}  # Using Docker"
echo -e "     ${BLUE}# Or use existing PostgreSQL and Redis instances${NC}"
echo -e ""
echo -e "  ${YELLOW}3.${NC} Run database migrations:"
echo -e "     ${BLUE}pnpm db:migrate${NC}"
echo -e ""
echo -e "  ${YELLOW}4.${NC} Start development:"
echo -e "     ${BLUE}pnpm dev${NC}"
echo -e ""
echo -e "For more information, see ${BLUE}README.md${NC}"
echo ""
