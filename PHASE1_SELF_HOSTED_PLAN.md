# Phase 1: Self-Hosted Docker Support (75% Time Reduction Plan)

**Target:** ~3.5 days (was ~2 weeks)  
**Branch:** `feat/self-hosted-docker`  
**Goal:** Users run `./install.sh` → get working Scout at `http://localhost:3000` with their own API keys

---

## Reasoning & Research Basis

Analyzed Rakazo's self-hosting architecture (`docker-compose.yml`, `install-images.sh`):

| Rakazo Pattern | Scout Adoption |
|----------------|----------------|
| Single `docker-compose.yml` with Postgres + API + Worker + Supervisor + Computer | **Simplify:** Postgres + App only (Cloud Computer = optional external service) |
| `install-images.sh` downloads pinned Compose files, generates `.env` with secrets | **Adopt:** `install.sh` generates `.env`, runs migrations, starts stack |
| `.env.images.example` template with all vars documented | **Adopt:** `.env.selfhost.example` |
| Railway/Render/DO one-click deploy templates | **Adopt:** `infra/railway.toml`, `infra/render.yaml`, `infra/digitalocean/appspec.yaml` |
| `output: 'standalone'` Next.js build for Docker | **Adopt:** Add to `next.config.ts` |
| Database roles (owner + app user with RLS) | **Defer:** Single `DATABASE_URL` for v1 (simpler, matches current schema) |

---

## Step-by-Step Implementation Plan

### Day 1: Docker Foundation (4-5 hrs)

#### 1.1 `Dockerfile` (30 min)
```dockerfile
# Multi-stage: deps → builder → runner
# Output: standalone Next.js + node_modules + prisma/drizzle
# Base: node:20-alpine
# Non-root user (nextjs:1001)
```

#### 1.2 `docker-compose.yml` (1 hr)
```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: scout
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: scout
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck: pg_isready

  app:
    build: .
    ports: ["3000:3000"]
    environment:
      DATABASE_URL: postgres://scout:${POSTGRES_PASSWORD}@postgres:5432/scout
      NODE_ENV: production
      # All other vars from .env (passed through)
    env_file: .env
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped

volumes:
  postgres_data:
```

#### 1.3 `next.config.ts` update (15 min)
```ts
const nextConfig: NextConfig = {
  output: 'standalone',  // Required for Docker
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // ...existing headers
};
```

#### 1.4 `.env.selfhost.example` (30 min)
- Split from `.env.example`: SaaS defaults removed, all vars documented with comments
- Required: `DATABASE_URL`, `AUTH_SECRET`, `GEMINI_API_KEY`
- Optional: `HUNTER_API_KEY`, `TAVILY_API_KEY`, `CLOUDHIKE_API_KEY`, etc.

#### 1.5 `package.json` scripts (15 min)
```json
"docker:build": "docker build -t scout .",
"docker:up": "docker compose up -d",
"docker:down": "docker compose down",
"docker:logs": "docker compose logs -f",
"db:migrate:docker": "docker compose run --rm -w /app app npx drizzle-kit migrate --config=drizzle.config.ts"
```

---

### Day 2: Installer Script & Automation (4-5 hrs)

#### 2.1 `infra/install.sh` (2 hrs)
```bash
#!/usr/bin/env bash
set -Eeuo pipefail

# 1. Check Docker + compose plugin
# 2. Create project dir, cd into it
# 3. Download docker-compose.yml + .env.selfhost.example (or use local)
# 4. Generate .env with random secrets:
#    - POSTGRES_PASSWORD=$(openssl rand -hex 16)
#    - AUTH_SECRET=$(openssl rand -hex 32)
#    - ENCRYPTION_KEY=$(openssl rand -hex 32)
#    - (prompt for required API keys or leave blank)
# 5. docker compose pull
# 6. docker compose up -d postgres
# 7. Wait for postgres healthcheck
# 8. docker compose run --rm -w /app app npx drizzle-kit migrate --config=drizzle.config.ts
# 9. docker compose up -d app
# 10. Print success: "Scout running at http://localhost:3000"
```

#### 2.2 `infra/install.ps1` (30 min) — Windows PowerShell equivalent

#### 2.3 Test locally (1.5 hrs)
```bash
cd /tmp && mkdir test-scout && cd test-scout
curl -fsSLO https://raw.githubusercontent.com/<repo>/main/infra/install.sh
bash install.sh
# Verify: curl http://localhost:3000 → 200 OK
```

---

### Day 3: Deploy Templates & Docs (3-4 hrs)

#### 3.1 `infra/railway.toml` (30 min)
```toml
[build]
builder = "nixpacks"
[deploy]
healthcheckPath = "/api/health"
restartPolicyType = "on_failure"
```

#### 3.2 `infra/render.yaml` (30 min)
```yaml
services:
  - type: web
    name: scout
    env: docker
    dockerfilePath: ./Dockerfile
    envVars:
      - key: DATABASE_URL
        fromDatabase: scout-db
      - key: AUTH_SECRET
        generateValue: true
      - key: GEMINI_API_KEY
        sync: false
```

#### 3.3 `infra/digitalocean/appspec.yaml` (30 min)

#### 3.4 `docs/self-host.md` (1.5 hrs)
- Prerequisites (Docker, 2GB RAM, domain for HTTPS)
- Quick start: `curl -fsSL ... | bash`
- Configuration: all env vars table
- Upgrading: `docker compose pull && docker compose up -d`
- Backup: `docker compose exec postgres pg_dump ...`
- Troubleshooting: common issues

#### 3.5 `docs/self-host-production.md` (1 hr)
- Caddy/Traefik reverse proxy with auto-HTTPS
- Resource limits, logging, monitoring
- Database backup/restore scripts

---

### Day 4: Polish & Verification (2-3 hrs)

#### 4.1 CI/CD Integration (1 hr)
- Add `docker-build` job to `.github/workflows/ci.yml`
- Test build on every PR

#### 4.2 README Updates (30 min)
- Add "Self-Hosted" section with install command
- Deploy buttons (Railway, Render, DO)

#### 4.3 Final Verification (1 hr)
```bash
pnpm run verify          # All checks pass
pnpm docker:build        # Build succeeds
pnpm docker:up           # Stack starts
curl localhost:3000      # 200 OK
pnpm db:migrate:docker   # Migrations apply
```

---

## Files Created/Modified Summary

| File | Type | Est. Time |
|------|------|-----------|
| `Dockerfile` | New | 30 min |
| `docker-compose.yml` | New | 1 hr |
| `next.config.ts` | Modify | 15 min |
| `.env.selfhost.example` | New | 30 min |
| `package.json` | Modify | 15 min |
| `infra/install.sh` | New | 2 hrs |
| `infra/install.ps1` | New | 30 min |
| `infra/railway.toml` | New | 30 min |
| `infra/render.yaml` | New | 30 min |
| `infra/digitalocean/appspec.yaml` | New | 30 min |
| `docs/self-host.md` | New | 1.5 hrs |
| `docs/self-host-production.md` | New | 1 hr |
| `.github/workflows/ci.yml` | Modify | 1 hr |
| `README.md` | Modify | 30 min |

**Total: ~11 hrs (~1.5 days focused) vs 80 hrs (2 weeks)**

---

## What's Explicitly NOT in Phase 1 (Deferred)

| Feature | Reason |
|---------|--------|
| Pluggable Cloud Computer providers (e2b, Daytona) | Users can use CloudHike Cloud Computer via `CLOUDHIKE_API_KEY` |
| Better Auth / self-hosted auth replacement | CloudHike Auth works via `APPWRITE_*` vars; keep for v1 |
| BullMQ/Redis job queue | In-process `after()` works in Docker; CloudHike Jobs for prod |
| Database roles (owner + app user) | Single `DATABASE_URL` simpler; matches current schema |
| MCP stdio servers | Advanced; defer to Phase 2 |
| Desktop/mobile clients | Web-only for self-hosted v1 |

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| `next build` fails in Docker | Test `pnpm run build` locally first; `output: 'standalone'` is well-supported |
| Migrations fail in container | Run `db:migrate` as separate `docker compose run --rm` step before starting app |
| Env vars not passed correctly | Use `env_file: .env` in compose; test with `docker compose config` |
| Port conflicts on host | Default 3000; document `WEB_PORT` override |

---

## Next Steps

**Ready to execute.** Shall I start with **Day 1** (Dockerfile, docker-compose.yml, next.config.ts, .env.selfhost.example, package.json scripts)?