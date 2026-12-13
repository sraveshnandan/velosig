> **Historical reference.** For the current Appwrite container, follow the [self-host guide](self-host.md). The older PostgreSQL, installer and authentication steps below do not apply to this deployment.

# Production Self-Hosting Guide

This guide covers hardening Scout for production use on your own infrastructure.

## Architecture Overview

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Caddy     │────▶│   Scout     │────▶│  PostgreSQL │
│  (HTTPS)    │     │  (Next.js)  │     │  (Docker)   │
└─────────────┘     └─────────────┘     └─────────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │  Appwrite   │
                    │  (Auth/DB)  │
                    └─────────────┘
```

---

## 1. Reverse Proxy with Automatic HTTPS (Caddy)

### Why Caddy?
- Automatic Let's Encrypt certificates
- HTTP/2, HTTP/3 support
- Simple configuration
- Built-in security headers

### Install Caddy

```bash
# Ubuntu/Debian
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install caddy

# RHEL/Fedora
sudo dnf install 'dnf-command(copr)'
sudo dnf copr enable @caddy/caddy
sudo dnf install caddy
```

### Caddyfile

```bash
cat > /etc/caddy/Caddyfile <<'EOF'
# Global options
{
    admin off
    email admin@yourdomain.com
}

scout.yourdomain.com {
    # Security headers
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "SAMEORIGIN"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "camera=(), microphone=(), geolocation=()"
        -Server
    }
    
    # Reverse proxy to Scout
    reverse_proxy localhost:3000 {
        # WebSocket support for SSE
        header_up Host {host}
        header_up X-Real-IP {remote}
        header_up X-Forwarded-For {remote}
        header_up X-Forwarded-Proto {scheme}
        
        # Timeouts
        transport http {
            read_timeout 300s
            write_timeout 300s
        }
    }
    
    # Optional: Rate limiting for API
    @api {
        path /api/*
    }
    rate_limit @api {
        zone api 10r/s
        respond /rate-limit.html 429
    }
}
EOF

sudo systemctl reload caddy
```

---

## 2. Resource Limits & Monitoring

### Docker Compose Override (`docker-compose.override.yml`)

```yaml
services:
  postgres:
    deploy:
      resources:
        limits:
          memory: 2G
        reservations:
          memory: 1G
    # Enable WAL archiving for point-in-time recovery
    command: >
      postgres
      -c wal_level=replica
      -c max_wal_senders=3
      -c wal_keep_segments=64
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./backups:/backups

  app:
    deploy:
      resources:
        limits:
          memory: 2G
          cpus: '2.0'
        reservations:
          memory: 1G
          cpus: '1.0'
    environment:
      # Production optimizations
      NODE_ENV: production
      NEXT_TELEMETRY_DISABLED: 1
      # Increase Node.js memory limit
      NODE_OPTIONS: "--max-old-space-size=1536"
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "5"
    # Health check already in Dockerfile
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 20s
```

---

## 3. Database Backup Strategy

### Automated Backup Script (`scripts/backup.sh`)

```bash
#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_DIR="/backups"
RETENTION_DAYS=30
DATE=$(date +%F_%H-%M-%S)
BACKUP_FILE="${BACKUP_DIR}/scout_${DATE}.sql.gz"

# Create backup
docker compose exec -T postgres pg_dump -U scout scout | gzip > "${BACKUP_FILE}"

# Verify backup
if [[ -s "${BACKUP_FILE}" ]]; then
    echo "Backup created: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"
else
    echo "ERROR: Backup file is empty!" >&2
    exit 1
fi

# Clean old backups
find "${BACKUP_DIR}" -name "scout_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

echo "Backup completed successfully"
```

### Cron Job (on host)

```bash
# Add to root crontab
sudo crontab -e

# Daily at 2 AM
0 2 * * * /path/to/scout/scripts/backup.sh >> /var/log/scout-backup.log 2>&1
```

### Point-in-Time Recovery (WAL-G)

For critical production, consider [WAL-G](https://github.com/wal-g/wal-g) for continuous archiving:

```bash
# Install WAL-G
wget https://github.com/wal-g/wal-g/releases/download/v2.0.1/wal-g.linux-amd64.tar.gz
tar -xzf wal-g.linux-amd64.tar.gz
sudo mv wal-g /usr/local/bin/

# Configure in postgres command (see override above)
# Set AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
```

---

## 4. Log Aggregation

### Loki + Grafana (Recommended)

```yaml
# docker-compose.logging.yml
services:
  loki:
    image: grafana/loki:2.9
    ports: ["3100:3100"]
    volumes: ["./loki:/etc/loki"]
    command: -config.file=/etc/loki/loki.yaml

  promtail:
    image: grafana/promtail:2.9
    volumes:
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - ./promtail:/etc/promtail
    command: -config.file=/etc/promtail/promtail.yaml

  grafana:
    image: grafana/grafana:10.2
    ports: ["3001:3000"]
    environment:
      GF_SECURITY_ADMIN_USER: admin
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
    volumes: ["./grafana:/etc/grafana"]
```

---

## 5. Secrets Management

### Option 1: Docker Secrets (Swarm mode)

```yaml
# docker-compose.secrets.yml
secrets:
  gemini_api_key:
    file: ./secrets/gemini_api_key.txt
  appwrite_api_key:
    file: ./secrets/appwrite_api_key.txt
  auth_secret:
    file: ./secrets/auth_secret.txt

services:
  app:
    secrets:
      - gemini_api_key
      - appwrite_api_key
      - auth_secret
    environment:
      GEMINI_API_KEY_FILE: /run/secrets/gemini_api_key
      APPWRITE_API_KEY_FILE: /run/secrets/appwrite_api_key
      AUTH_SECRET_FILE: /run/secrets/auth_secret
```

Modify app to read from `_FILE` variants:

```ts
// lib/utils.ts
export function getSecret(name: string): string {
  const fileEnv = `${name}_FILE`;
  if (process.env[fileEnv]) {
    return require('fs').readFileSync(process.env[fileEnv], 'utf8').trim();
  }
  return process.env[name] ?? '';
}
```

### Option 2: Infisical / HashiCorp Vault

```bash
# Infisical CLI
infisical run --env=prod --projectId=xxx -- pnpm docker:up
```

---

## 6. Zero-Downtime Deployments

### Blue-Green with Docker Compose

```bash
# 1. Deploy to green environment
docker compose -p scout-green -f docker-compose.yml -f docker-compose.override.yml up -d --build

# 2. Run migrations on green
docker compose -p scout-green run --rm -w /app app npx drizzle-kit migrate --config=drizzle.config.ts

# 3. Health check green
curl -f https://green.scout.yourdomain.com/api/health

# 4. Switch Caddy upstream
# Edit Caddyfile: reverse_proxy green:3000
sudo systemctl reload caddy

# 5. Decommission blue
docker compose -p scout-blue down
```

---

## 7. Monitoring & Alerting

### Health Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/health` | Liveness (load balancer) |
| `GET /api/health/ready` | Readiness (k8s/rolling deploy) |

Add to `app/api/health/route.ts`:

```ts
export async function GET() {
  // Check database
  await db.execute(sql`SELECT 1`);
  
  // Check Appwrite
  const res = await fetch(`${process.env.APPWRITE_ENDPOINT}/health`);
  if (!res.ok) throw new Error('Appwrite unhealthy');
  
  return Response.json({ status: 'ok', timestamp: new Date().toISOString() });
}
```

### Prometheus Metrics

```ts
// lib/metrics.ts
import { Metrics } from 'prom-client';

export const httpRequests = new Metrics.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'path', 'status'],
});
```

---

## 8. Security Hardening

### Network Isolation

```yaml
# docker-compose.security.yml
networks:
  frontend:
    driver: bridge
  backend:
    driver: bridge
    internal: true  # No internet access

services:
  postgres:
    networks: [backend]
  app:
    networks: [frontend, backend]
```

### Container Security

```dockerfile
# In Dockerfile (already implemented)
USER nextjs                    # Non-root
RUN chown -R nextjs:nodejs .  # Own files
```

### Rate Limiting (Caddy)

```caddy
# In Caddyfile
@auth {
    path /api/auth/*
}
rate_limit @auth {
    zone auth 5r/m
    respond "Too many requests" 429
}
```

---

## 9. Disaster Recovery

### Recovery Time Objectives

| Scenario | RTO | RPO |
|----------|-----|-----|
| Container crash | < 30s | 0 (auto-restart) |
| Host failure | < 10m | < 24h (daily backup) |
| Database corruption | < 1h | < 24h |
| Region outage | < 1h | < 1h (cross-region replica) |

### Recovery Procedures

**Database Restore:**
```bash
# 1. Stop app
docker compose stop app

# 2. Restore backup
docker compose exec -T postgres psql -U scout scout < backup_2024-01-15.sql

# 3. Start app
docker compose start app
```

**Full Stack Restore (new host):**
```bash
# 1. Install Docker + Caddy
# 2. Clone repo, run install.sh --prepare-only
# 3. Restore database
# 4. docker compose up -d
# 5. Update DNS
```

---

## 10. Checklist Before Going Live

- [ ] Domain configured with Caddy (HTTPS working)
- [ ] All required env vars set in `.env`
- [ ] `AUTH_SECRET` and `ENCRYPTION_KEY` are 32-byte hex
- [ ] Database backups automated and tested
- [ ] Log aggregation configured
- [ ] Health checks passing
- [ ] Rate limiting enabled
- [ ] Non-root containers verified
- [ ] Resource limits set
- [ ] Monitoring/alerting configured
- [ ] Disaster recovery plan documented
- [ ] Load tested (locust/k6)

---

## Support

- **Issues:** https://github.com/sraveshnandan/velosig/issues
- **Security:** See `SECURITY.md`