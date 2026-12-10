#!/usr/bin/env bash
# Scout Self-Hosted Installer
# Usage: curl -fsSL https://raw.githubusercontent.com/<repo>/main/infra/install.sh | bash
# Or: bash install.sh [--prepare-only] [--local] [--pull-never] [--offline]

set -Eeuo pipefail

# Configuration
readonly REPO="sraveshnandan/velosig"
readonly BRANCH="main"
readonly DOWNLOAD_BASE="https://raw.githubusercontent.com/${REPO}/${BRANCH}/infra"
readonly COMPOSE_FILE="docker-compose.yml"
readonly ENV_EXAMPLE=".env.selfhost.example"
readonly ENV_FILE=".env"

# Colors for output
readonly RED='\033[0;31m'
readonly GREEN='\033[0;32m'
readonly YELLOW='\033[1;33m'
readonly BLUE='\033[0;34m'
readonly NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $*"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $*"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" >&2; }

fail() {
  log_error "$*"
  exit 1
}

# Parse arguments
prepare_only=false
skip_existing=false
pull_never=false
offline=false

for arg in "$@"; do
  case "$arg" in
    --prepare-only)
      prepare_only=true
      ;;
    --local)
      skip_existing=true
      ;;
    --pull-never)
      pull_never=true
      ;;
    --offline)
      skip_existing=true
      pull_never=true
      offline=true
      ;;
    --help|-h)
      cat <<EOF
Usage: bash install.sh [options]

Options:
  --prepare-only   Download files and generate .env, but don't start services
  --local          Use existing docker-compose.yml and .env files (skip download)
  --pull-never     Don't pull Docker images (use local images)
  --offline        Air-gap mode: --local + --pull-never
  --help           Show this help

Environment variables:
  SCOUT_INSTALL_DIR    Installation directory (default: ./scout)
  POSTGRES_PASSWORD    Override generated postgres password
  AUTH_SECRET          Override generated auth secret
  ENCRYPTION_KEY       Override generated encryption key
EOF
      exit 0
      ;;
    *)
      fail "Unknown option: $arg. Use --help for usage."
      ;;
  esac
done

# Installation directory
INSTALL_DIR="${SCOUT_INSTALL_DIR:-$(pwd)/scout}"
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

log_info "Installing Scout to $INSTALL_DIR"

# Check requirements
check_requirements() {
  log_info "Checking requirements..."
  
  if ! command -v docker >/dev/null 2>&1; then
    fail "Docker is not installed. Install from https://docs.docker.com/get-docker/"
  fi
  
  if ! docker compose version >/dev/null 2>&1; then
    fail "Docker Compose plugin is not available. Install Docker Compose v2."
  fi
  
  if ! command -v openssl >/dev/null 2>&1; then
    fail "openssl is required for generating secrets."
  fi
  
  if ! command -v curl >/dev/null 2>&1 && [[ "$offline" != true ]]; then
    fail "curl is required for downloading files."
  fi
  
  log_success "All requirements met"
}

# Download files from GitHub
download_files() {
  if [[ "$skip_existing" == true ]]; then
    log_info "Skipping download (--local flag)"
    return
  fi
  
  log_info "Downloading compose and env files..."
  
  for file in "$COMPOSE_FILE" "$ENV_EXAMPLE"; do
    local url="${DOWNLOAD_BASE}/${file}"
    log_info "Downloading $file from $url"
    if ! curl -fsSL "$url" -o "$file"; then
      fail "Failed to download $file from $url"
    fi
  done
  
  log_success "Files downloaded"
}

# Generate .env with random secrets
generate_env() {
  if [[ -f "$ENV_FILE" ]]; then
    log_warn "$ENV_FILE already exists, preserving it"
    return
  fi
  
  log_info "Generating $ENV_FILE with secure secrets..."
  
  # Generate secrets
  local postgres_password="${POSTGRES_PASSWORD:-$(openssl rand -hex 16)}"
  local auth_secret="${AUTH_SECRET:-$(openssl rand -hex 32)}"
  local encryption_key="${ENCRYPTION_KEY:-$(openssl rand -hex 32)}"
  
  # Copy example and replace placeholders
  cp "$ENV_EXAMPLE" "$ENV_FILE"
  
  # Replace generated secrets
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$postgres_password/" "$ENV_FILE"
  sed -i "s/^AUTH_SECRET=.*/AUTH_SECRET=$auth_secret/" "$ENV_FILE"
  sed -i "s/^ENCRYPTION_KEY=.*/ENCRYPTION_KEY=$encryption_key/" "$ENV_FILE"
  
  # Prompt for required API keys
  echo
  log_info "Please provide the following required API keys (press Enter to skip and edit .env later):"
  
  read -p "  Appwrite Endpoint [https://cloud.appwrite.io/v1]: " appwrite_endpoint
  appwrite_endpoint="${appwrite_endpoint:-https://cloud.appwrite.io/v1}"
  sed -i "s|^APPWRITE_ENDPOINT=.*|APPWRITE_ENDPOINT=$appwrite_endpoint|" "$ENV_FILE"
  sed -i "s|^NEXT_PUBLIC_APPWRITE_ENDPOINT=.*|NEXT_PUBLIC_APPWRITE_ENDPOINT=$appwrite_endpoint|" "$ENV_FILE"
  
  read -p "  Appwrite Project ID: " appwrite_project_id
  if [[ -n "$appwrite_project_id" ]]; then
    sed -i "s/^APPWRITE_PROJECT_ID=.*/APPWRITE_PROJECT_ID=$appwrite_project_id/" "$ENV_FILE"
    sed -i "s/^NEXT_PUBLIC_APPWRITE_PROJECT_ID=.*/NEXT_PUBLIC_APPWRITE_PROJECT_ID=$appwrite_project_id/" "$ENV_FILE"
  fi
  
  read -p "  Appwrite API Key: " appwrite_api_key
  if [[ -n "$appwrite_api_key" ]]; then
    sed -i "s/^APPWRITE_API_KEY=.*/APPWRITE_API_KEY=$appwrite_api_key/" "$ENV_FILE"
  fi
  
  read -p "  Appwrite Database ID: " appwrite_database_id
  if [[ -n "$appwrite_database_id" ]]; then
    sed -i "s/^APPWRITE_DATABASE_ID=.*/APPWRITE_DATABASE_ID=$appwrite_database_id/" "$ENV_FILE"
  fi
  
  read -p "  Google OAuth Client ID: " google_client_id
  if [[ -n "$google_client_id" ]]; then
    sed -i "s/^GOOGLE_CLIENT_ID=.*/GOOGLE_CLIENT_ID=$google_client_id/" "$ENV_FILE"
  fi
  
  read -p "  Google OAuth Client Secret: " google_client_secret
  if [[ -n "$google_client_secret" ]]; then
    sed -i "s/^GOOGLE_CLIENT_SECRET=.*/GOOGLE_CLIENT_SECRET=$google_client_secret/" "$ENV_FILE"
  fi
  
  read -p "  Gemini API Key: " gemini_api_key
  if [[ -n "$gemini_api_key" ]]; then
    sed -i "s/^GEMINI_API_KEY=.*/GEMINI_API_KEY=$gemini_api_key/" "$ENV_FILE"
  fi
  
  read -p "  Hunter API Key (optional): " hunter_api_key
  if [[ -n "$hunter_api_key" ]]; then
    sed -i "s/^HUNTER_API_KEY=.*/HUNTER_API_KEY=$hunter_api_key/" "$ENV_FILE"
  fi
  
  read -p "  Tavily API Key (optional): " tavily_api_key
  if [[ -n "$tavily_api_key" ]]; then
    sed -i "s/^TAVILY_API_KEY=.*/TAVILY_API_KEY=$tavily_api_key/" "$ENV_FILE"
  fi
  
  read -p "  CloudHike API Key (optional, for Deep Search): " cloudhike_api_key
  if [[ -n "$cloudhike_api_key" ]]; then
    sed -i "s/^CLOUDHIKE_API_KEY=.*/CLOUDHIKE_API_KEY=$cloudhike_api_key/" "$ENV_FILE"
  fi
  
  log_success "Environment file generated at $INSTALL_DIR/$ENV_FILE"
  log_warn "IMPORTANT: Review $ENV_FILE and fill in any missing values before starting!"
}

# Pull Docker images
pull_images() {
  if [[ "$pull_never" == true ]]; then
    log_info "Skipping image pull (--pull-never flag)"
    return
  fi
  
  log_info "Pulling Docker images..."
  docker compose pull
  log_success "Images pulled"
}

# Start PostgreSQL and wait for healthcheck
start_postgres() {
  log_info "Starting PostgreSQL..."
  docker compose up -d postgres
  
  log_info "Waiting for PostgreSQL to be healthy..."
  local retries=30
  while [[ $retries -gt 0 ]]; do
    if docker compose exec -T postgres pg_isready -U scout -d scout >/dev/null 2>&1; then
      log_success "PostgreSQL is ready"
      return
    fi
    sleep 2
    ((retries--))
  done
  fail "PostgreSQL did not become healthy in time"
}

# Run database migrations
run_migrations() {
  log_info "Running database migrations..."
  if docker compose run --rm -w /app app npx drizzle-kit migrate --config=drizzle.config.ts; then
    log_success "Migrations completed"
  else
    fail "Migrations failed. Check logs with: docker compose logs app"
  fi
}

# Start the application
start_app() {
  if [[ "$prepare_only" == true ]]; then
    log_info "Prepare-only mode: skipping app startup"
    log_info "To start Scout later, run: docker compose up -d app"
    return
  fi
  
  log_info "Starting Scout application..."
  docker compose up -d app
  
  log_info "Waiting for application to be ready..."
  local retries=30
  while [[ $retries -gt 0 ]]; do
    if curl -fsS "http://localhost:${WEB_PORT:-3000}/api/health" >/dev/null 2>&1; then
      log_success "Scout is running at http://localhost:${WEB_PORT:-3000}"
      return
    fi
    sleep 2
    ((retries--))
  done
  
  log_warn "Application health check timed out. Check logs with: docker compose logs app"
  log_info "Scout should be available at http://localhost:${WEB_PORT:-3000}"
}

# Main installation flow
main() {
  echo
  log_info "═══════════════════════════════════════════════════════════════"
  log_info "  Scout Self-Hosted Installer"
  log_info "═══════════════════════════════════════════════════════════════"
  echo
  
  check_requirements
  download_files
  generate_env
  
  if [[ "$prepare_only" != true ]]; then
    pull_images
    start_postgres
    run_migrations
    start_app
  fi
  
  echo
  log_success "═══════════════════════════════════════════════════════════════"
  log_success "  Installation complete!"
  log_success "═══════════════════════════════════════════════════════════════"
  echo
  log_info "Next steps:"
  echo "  1. Review and complete $INSTALL_DIR/$ENV_FILE"
  echo "  2. Access Scout at: http://localhost:${WEB_PORT:-3000}"
  echo "  3. View logs: docker compose logs -f"
  echo "  4. Stop: docker compose down"
  echo "  5. Update: docker compose pull && docker compose up -d"
  echo
}

main "$@"