# Velosig — Autonomous AI Intent & Lead Operations

> **Scout** is an autonomous AI agent that finds high-intent buyers from public conversations, scores them 0–100, verifies decision-maker emails, and drafts 90/10 help-first outreach — all for human review before anything is sent.

---

## What it does

| Phase | Capability | Details |
|-------|------------|---------|
| **Discover** | Public-signal search | Reddit, Hacker News, Bluesky, GitHub, X (via connected account), and the open web |
| **Qualify** | Intent & fit scoring | 0–100 combined score; typed buying signals (release, funding, pain, complaint, job burst, exec hire, tool change) |
| **Enrich** | B2B de-anonymization | Trace social handles → GitHub bios → company `/team` pages → Hunter.io MX verification; zero guessed emails |
| **Draft** | 90/10 Help-First outreach | Community-safe reply comments, DMs, and cold emails — auto-checks subreddit rules for link/promo bans |
| **Operate** | Pipelines & alerts | 1-click sync to Smartlead / Instantly / HubSpot; Slack/Discord/Telegram webhooks on ≥80 scores; scheduled daily sweeps |
| **Deep search** | Cloud Computer | Headless Chrome on a Linux desktop — pluggable provider (CloudHike default; E2B, Daytona, or local Docker via `COMPUTER_PROVIDER`) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│  Next.js 16 (App Router) + React 19 + TypeScript                   │
├─────────────────────────────────────────────────────────────────────┤
│  Auth: CloudHike (Appwrite) session cookies                        │
│  DB:  PostgreSQL via Drizzle ORM (Appwrite TablesDB adapter)       │
│  AI:  Google Gemini (OpenAI-compatible) + Cerebras fallback        │
│  Jobs: In-process `after()` in dev; CloudHike Jobs in prod         │
│  Computer: Pluggable Linux desktop + Chrome (deep phase)            │
│             CloudHike (default), E2B, Daytona, local Docker         │
└─────────────────────────────────────────────────────────────────────┘
```

### Key directories

```
app/
  (app)/           # Authenticated dashboard routes
  (auth)/          # Sign-in / sign-up pages
  api/             # Route handlers (REST + SSE)
components/
  app/             # Dashboard UI (sidebar, leads table, pipelines, etc.)
  ui/              # shadcn/ui primitives (Button, Input, Dialog, …)
lib/
  ai/              # LLM prompts, agents, tools (lead-agent, computer-agent)
  auth.ts          # Session management
  businesses.ts    # Business CRUD + switcher
  leads.ts         # Lead runs, listing, quota, pipelines
  plans.ts         # Free/Pro limits, advisory locks
  email-verify.ts  # MX + disposable check via Hunter.io
db/
  schema.ts        # Drizzle tables (users, businesses, leads, runs, …)
  appwrite-db.ts   # Appwrite TablesDB → Drizzle query adapter
scripts/
  test-*.ts        # LLM resilience, assistant BYOK, search signals
```

---

## Getting started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Appwrite project (Cloud or self-hosted)
- Google Cloud project (OAuth) + Gemini API key
- (Optional) Hunter.io API key for email verification
- (Optional) Cloud Computer provider — CloudHike (default), E2B, Daytona, or local Docker

### Environment variables

```bash
# Appwrite (required)
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
APPWRITE_PROJECT_ID=your-project-id
APPWRITE_API_KEY=your-server-api-key
APPWRITE_DATABASE_ID=your-database-id

# Auth
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=your-project-id
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-secret

# AI (at least one provider)
GEMINI_API_KEY=your-gemini-key
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
GEMINI_MODEL=gemini-3.8-flash
CEREBRAS_API_KEY=your-cerebras-key          # fallback

# Email verification (optional but recommended)
HUNTER_API_KEY=your-hunter-key

# Cloud Computer (optional, for deep searches)
# Choose one provider via COMPUTER_PROVIDER (default: cloudhike)
COMPUTER_PROVIDER=cloudhike       # cloudhike | e2b | daytona | local-docker

# CloudHike (default)
COMPUTERS_API_KEY=your-cloudhike-key
COMPUTERS_API_URL=https://api.cloudhike.dev

# E2B desktop sandbox
E2B_API_KEY=your-e2b-key
E2B_BASE_URL=https://api.e2b.com
E2B_TEMPLATE_ID=e2b-desktop

# Daytona sandbox
DAYTONA_API_KEY=your-daytona-key
DAYTONA_API_URL=https://api.daytona.io
DAYTONA_TARGET=default
DAYTONA_IMAGE=browserless/chrome:1.63

# Local Docker (runs Chrome in a container on this host)
LOCAL_DOCKER_IMAGE=browserless/chrome:1.63

# Feature flags
MOCK_LEADS=false          # disable seeded sample leads
```

### Install & run

```bash
pnpm install
pnpm db:push           # creates tables in Appwrite (run once)
pnpm dev               # http://localhost:3000
```

### Production build

```bash
pnpm run verify        # deps, lint, typecheck, all tests, build
pnpm build             # standalone output in .next/standalone
```

---

## Self-Hosted (Docker)

Run Scout entirely on your own infrastructure with Docker Compose — no Vercel account required.

### Quick start

```bash
# 1. Clone and enter the directory
git clone https://github.com/sraveshnandan/velosig.git
cd velosig

# 2. Copy the self-hosted env template
cp .env.selfhost.example .env

# 3. Edit .env with your keys (required: Appwrite, Gemini, secrets)
#    Set COMPUTER_PROVIDER=cloudhike|e2b|daytona|local-docker (default: cloudhike)

# 4. Start the stack
docker compose up -d

# 5. Run migrations (first time only)
docker compose run --rm -w /app app npx drizzle-kit migrate --config=drizzle.config.ts

# 6. Access Scout at http://localhost:3000
```

### Computer provider options

| Provider | `COMPUTER_PROVIDER` | Required keys | Best for |
|----------|---------------------|---------------|----------|
| CloudHike | `cloudhike` | `COMPUTERS_API_KEY`, `COMPUTERS_API_URL` | Managed cloud computer (default) |
| E2B | `e2b` | `E2B_API_KEY` | Ephemeral desktop sandboxes |
| Daytona | `daytona` | `DAYTONA_API_KEY` | Daytona-managed sandboxes |
| Local Docker | `local-docker` | `LOCAL_DOCKER_IMAGE` | Run Chrome in a container on your host |

See [`docs/self-host.md`](docs/self-host.md) for the full self-hosting guide, production deployment, database backups, and troubleshooting.

---

## Plans & limits

| Feature | Free | Pro |
|---------|------|-----|
| Daily searches | 2 | 10 |
| Leads per search | 5 | 100 |
| Deep (Cloud Computer) search | ❌ | ✅ |
| Competitor engager tracking | ❌ | ✅ |
| Scheduled recurring runs | ❌ | ✅ |
| Pipeline automation (Smartlead, Instantly, HubSpot) | ❌ | ✅ |
| Slack/Discord/Telegram alerts | ❌ | ✅ |

Quota is enforced via **PostgreSQL advisory transaction locks** (`lockLeadQuota`) to be race-safe under concurrent requests.

---

## Safety & compliance

- **Read-only public data** — never auto-posts, auto-comments, auto-follows, or auto-DMs.
- **X DM queue** — drafts are created; a human must explicitly approve each send from their own signed-in X account on the Cloud Computer (daily cap enforced).
- **No CAPTCHA/2FA defeat** — Cloud Computer pauses and notifies the human when a login wall appears.
- **Email verification only** — extracts emails from visible text, `/contact`, `/about`, `/team` pages, or Hunter.io; never guesses.
- **Subreddit rule check** — fetches `/about/rules.json` before drafting; respects `bansLinks` and `bansPromotion`.
- **All AI output validated** — Zod schemas on every structured response; malformed drafts are discarded.

---

## Testing

```bash
pnpm run test:llm          # LLM fallback + BYOK resilience
pnpm run test:assistant    # Assistant tool failover
pnpm run test:search-signals  # Signal detection + scoring
pnpm run lint              # ESLint (zero warnings)
pnpm run typecheck         # tsc --noEmit
```

---

## Deploy

### Vercel (recommended)

1. Connect the repo.
2. Add all environment variables.
3. Deploy — `pnpm run verify` runs in CI.

### Docker (standalone)

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable pnpm && pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
```

---

## License

MIT — see [LICENSE](LICENSE).

---

## Links

- **Docs:** `/docs` (in-app)
- **Changelog:** `/changelog`
- **Security:** [SECURITY.md](SECURITY.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Code of Conduct:** [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)