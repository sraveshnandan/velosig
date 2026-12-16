> **Historical reference.** For the current Appwrite container, follow the [self-host guide](self-host.md). The older PostgreSQL, installer and authentication steps below do not apply to this deployment.

# Self-Host Configuration Reference

Complete reference for all environment variables, database setup, and secrets management.

---

## Environment Variables

### Required (Appwrite Auth)

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `APPWRITE_ENDPOINT` | Appwrite API endpoint | Yes | - |
| `APPWRITE_PROJECT_ID` | Appwrite project ID | Yes | - |
| `APPWRITE_API_KEY` | Server API key (Database, Users, Functions) | Yes | - |
| `APPWRITE_DATABASE_ID` | Database ID for Scout tables | Yes | - |
| `NEXT_PUBLIC_APPWRITE_ENDPOINT` | Client-side endpoint | Yes | - |
| `NEXT_PUBLIC_APPWRITE_PROJECT_ID` | Client-side project ID | Yes | - |

### Required (OAuth)

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Yes | - |
| `GOOGLE_CLIENT_SECRET` | Google OAuth secret | Yes | - |

### Required (AI)

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `GEMINI_API_KEY` | Google AI Studio API key | Yes | - |
| `GEMINI_BASE_URL` | Gemini endpoint | No | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `GEMINI_MODEL` | Model name | No | `gemini-3.8-flash` |
| `GEMINI_TEMPERATURE` | Temperature (0-1) | No | `0.3` |

### Required (Security)

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `AUTH_SECRET` | Session cookie secret (32-byte hex) | Yes | - |
| `ENCRYPTION_KEY` | Data encryption key (32-byte hex) | Yes | - |

### Optional (Email Verification)

| Variable | Description | Default |
|----------|-------------|---------|
| `HUNTER_API_KEY` | Hunter.io API key | - |

### Optional (Web Search)

| Variable | Description | Default |
|----------|-------------|---------|
| `TAVILY_API_KEY` | Tavily API key | - |
| `SEARXNG_URL` | Self-hosted SearXNG URL | - |

### Optional (Cloud Computer)

| Variable | Description | Default |
|----------|-------------|---------|
| `CLOUDHIKE_API_KEY` | CloudHike API key | - |
| `CLOUDHIKE_API_URL` | CloudHike API URL | `https://api.cloudhike.dev` |

### Optional (Agent-Reach public-source search)

| Variable | Description | Default |
|----------|-------------|---------|
| `AGENT_REACH_BIN` | Path to the pinned official Agent-Reach CLI in the isolated worker | - |
| `AGENT_REACH_HOME` | Dedicated writable Agent-Reach state directory, isolated from user homes | - |

Agent-Reach search is read-only and uses only allowlisted public channels. Do not expose browser profiles, cookies, passwords, or arbitrary commands to the application container.

### Optional (Background Jobs)

| Variable | Description | Default |
|----------|-------------|---------|
| `APPWRITE_JOB_DISPATCHER_FUNCTION_ID` | Appwrite function ID | `job_dispatcher` |
| `APPWRITE_JOB_SECRET` | Job webhook secret | - |
| `APP_URL` | Public app URL (for webhooks) | - |

### Optional (Integrations)

| Variable | Description | Default |
|----------|-------------|---------|
| `RESEND_API_KEY` | Resend email API | - |
| `SENDGRID_API_KEY` | SendGrid API | - |
| `SMARTLEAD_API_KEY` | Smartlead API | - |
| `INSTANTLY_API_KEY` | Instantly API | - |
| `HUBSPOT_API_KEY` | HubSpot API | - |
| `SLACK_WEBHOOK_URL` | Slack webhook | - |
| `DISCORD_WEBHOOK_URL` | Discord webhook | - |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token | - |
| `TELEGRAM_CHAT_ID` | Telegram chat ID | - |

### Feature Flags

| Variable | Description | Default |
|----------|-------------|---------|
| `MOCK_LEADS` | Enable mock leads for testing | `false` |
| `X_DM_DAILY_CAP` | X DM daily limit | `25` |
| `WEB_PORT` | Host port for app | `3000` |

---

## Database Configuration

### Database Roles (Production)

For production, use separate database users:

```sql
-- Run as postgres superuser
CREATE ROLE scout_owner WITH LOGIN PASSWORD 'owner_password';
CREATE ROLE scout_app WITH LOGIN PASSWORD 'app_password';

CREATE DATABASE scout OWNER scout_owner;

\c scout

-- Owner creates schema
GRANT ALL ON SCHEMA public TO scout_owner;

-- App user gets limited permissions
GRANT USAGE ON SCHEMA public TO scout_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO scout_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO scout_app;

-- Future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO scout_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO scout_app;
```

### Connection Strings

```bash
# Owner (migrations only)
DATABASE_MIGRATION_URL=postgres://scout_owner:owner_password@host:5432/scout

# App (runtime)
DATABASE_URL=postgres://scout_app:app_password@host:5432/scout
```

### Docker Compose with Roles

```yaml
services:
  postgres:
    environment:
      POSTGRES_USER: scout_owner
      POSTGRES_PASSWORD: owner_password
      POSTGRES_DB: scout
    # After first init, create app user:
    # docker compose exec postgres psql -U scout_owner -c "CREATE ROLE scout_app WITH LOGIN PASSWORD 'app_password'; GRANT ..."

  app:
    environment:
      DATABASE_URL: postgres://scout_app:app_password@postgres:5432/scout
```

### Migrations

```bash
# Development (owner)
DATABASE_URL=postgres://scout_owner:... pnpm db:migrate

# Production CI/CD (owner)
DATABASE_MIGRATION_URL=postgres://scout_owner:... pnpm db:migrate

# Runtime (app user)
DATABASE_URL=postgres://scout_app:...
```

---

## Secrets Management

### Generating Secrets

```bash
# 32-byte hex (64 chars)
openssl rand -hex 32

# 16-byte hex (32 chars)
openssl rand -hex 16

# Base64 (for some systems)
openssl rand -base64 32
```

### Required Secrets

| Secret | Length | Purpose |
|--------|--------|---------|
| `AUTH_SECRET` | 32 bytes (64 hex) | Session cookie signing |
| `ENCRYPTION_KEY` | 32 bytes (64 hex) | Data encryption at rest |
| `POSTGRES_PASSWORD` | 16+ bytes | Database password |
| `APPWRITE_API_KEY` | - | Appwrite server operations |
| `APPWRITE_JOB_SECRET` | 32+ bytes | Job webhook HMAC |

### Docker Secrets (Swarm)

```bash
# Create secret files
echo "your-gemini-key" > secrets/gemini_api_key.txt
echo "your-auth-secret" > secrets/auth_secret.txt
chmod 600 secrets/*.txt

# Deploy with secrets
docker stack deploy -c docker-compose.yml -c docker-compose.secrets.yml scout
```

### Infisical Integration

```bash
# Install CLI
curl -1sLf 'https://dl.cloudsmith.io/public/infisical/infisical-cli/gpg.key' | gpg --dearmor | sudo tee /usr/share/keyrings/infisical-archive-keyring.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/infisical-archive-keyring.gpg] https://dl.cloudsmith.io/public/infisical/infisical-cli/deb stable main' | sudo tee /etc/apt/sources.list.d/infisical.list
sudo apt update && sudo apt install infisical

# Run with secrets
infisical run --env=prod --projectId=xxx -- pnpm docker:up
```

### 1Password CLI

```bash
# op inject
op inject -i .env.template -o .env
```

---

## Appwrite Setup

### Cloud (Recommended for Self-Host)

1. Create account at https://cloud.appwrite.io
2. Create project → copy Project ID
3. Create API key (Server, scopes: Database, Users, Functions, Storage)
4. Create Database → copy Database ID
5. Enable Google OAuth in Auth → copy Client ID/Secret

### Self-Hosted Appwrite

```bash
# Docker Compose for Appwrite
docker run -d \
  --name appwrite \
  -p 80:80 -p 443:443 \
  -v appwrite-data:/usr/src/code/data \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e _APP_OPTIONS_ABUSE_LIMIT=1000 \
  -e _APP_OPTIONS_EMAIL_SMTP_HOST=smtp.example.com \
  appwrite/appwrite:1.5
```

Then use `APPWRITE_ENDPOINT=http://localhost/v1` (or your domain).

---

## Google OAuth Setup

1. Go to https://console.cloud.google.com/apis/credentials
2. Create OAuth 2.0 Client ID (Web application)
3. Authorized redirect URIs:
   - `https://yourdomain.com/auth/callback` (production)
   - `http://localhost:3000/auth/callback` (development)
4. Copy Client ID and Secret to `.env`

---

## CloudHike Cloud Computer (Optional)

For Deep Search phase:

1. Sign up at https://cloudhike.dev
2. Create API key
3. Add to `.env`:
   ```bash
   CLOUDHIKE_API_KEY=your-key
   CLOUDHIKE_API_URL=https://api.cloudhike.dev
   ```
4. Users connect social accounts in Scout → Deep Search works

---

## Network Ports

| Port | Service | Exposure |
|------|---------|----------|
| 80/443 | Caddy (reverse proxy) | Public |
| 3000 | Scout app | Internal (Caddy) |
| 5432 | PostgreSQL | Internal (Docker network) |
| 7091 | Cloud Computer supervisor | Internal (if used) |

---

## File Permissions

```bash
# .env should be readable only by owner
chmod 600 .env

# Secrets directory
chmod 700 secrets/
chmod 600 secrets/*
```

---

## Validation Checklist

Before starting:

- [ ] All required variables set in `.env`
- [ ] `AUTH_SECRET` and `ENCRYPTION_KEY` are 64-char hex
- [ ] Appwrite project has Database, Users, Functions scopes
- [ ] Google OAuth redirect URI matches your domain
- [ ] Gemini API key has quota
- [ ] Database accessible from app container
- [ ] Port 3000 (or WEB_PORT) not in use
- [ ] Docker Compose v2 installed

---

## Troubleshooting Config

### Appwrite Connection Failed

```bash
# Test Appwrite connectivity
curl -H "X-Appwrite-Project: $APPWRITE_PROJECT_ID" \
     -H "X-Appwrite-Key: $APPWRITE_API_KEY" \
     "$APPWRITE_ENDPOINT/health"
```

### Database Connection Failed

```bash
# Test from app container
docker compose exec app pg_isready -h postgres -U scout -d scout
```

### OAuth Redirect Mismatch

Ensure `NEXT_PUBLIC_APPWRITE_ENDPOINT` matches the domain users access.

---

## Migration from SaaS to Self-Hosted

1. Export data from SaaS (pg_dump)
2. Set up self-hosted stack
3. Import data (psql)
4. Update DNS to self-hosted domain
5. Verify all integrations work
