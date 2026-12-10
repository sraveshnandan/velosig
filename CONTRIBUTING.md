# Contributing to Velosig

Thank you for your interest in contributing! This guide covers the workflow, coding standards, and how to get your changes merged.

---

## Quick start

```bash
# 1. Fork the repo and clone your fork
git clone https://github.com/your-username/scout.git
cd scout

# 2. Install deps (pnpm required)
corepack enable pnpm
pnpm install

# 3. Copy env template and fill in your keys
cp .env.example .env   # see README for required vars

# 4. Run the dev server
pnpm dev
```

---

## Development workflow

### 1. Create a feature branch

```bash
git checkout -b feat/your-feature-name
# or
git checkout -b fix/your-bug-name
```

### 2. Make your changes

Follow the coding conventions below.

### 3. Run the verification gate locally

**This must pass before you push.**

```bash
pnpm run verify
# Runs: check:deps, test:llm, test:assistant, test:search-signals, lint, typecheck, build
```

### 4. Commit with conventional messages

```
feat: add competitor engager tracking to pipelines
fix: prevent draft generation on rate-limited leads
docs: update SECURITY.md with new vulnerability reporting process
refactor: extract SCOPE_GUIDANCE to lead-common.ts
```

### 5. Push and open a PR

- Target the `main` branch.
- Fill out the PR template.
- Ensure CI passes (same `pnpm run verify` gate runs on GitHub Actions).

---

## Coding conventions

### TypeScript / React

- **Strict mode:** `tsc --noEmit` must pass with zero errors.
- **No `any`:** Use proper types; `unknown` is preferred over `any`.
- **Server Components by default:** Only add `"use client"` when hooks/browser APIs are needed.
- **Async request APIs:** In Server Components, Server Actions, and Route Handlers, always `await cookies()` and `await headers()`. Route params are promises: `const { id } = await params;`.
- **Background work:** Use `after()` from `next/server` for post-response execution.

### AI / LLM code

- All AI utilities are **server-only** (`import "server-only"`).
- Structured output → `geminiJson(schema, system, user)` with Zod validation.
- Never re-introduce Moonshot/Kimi APIs; the platform uses **Google Gemini** via `lib/ai/gemini.ts`.
- Environment: `GEMINI_API_KEY`, `GEMINI_BASE_URL`, `GEMINI_MODEL`, `GEMINI_TEMPERATURE`, `GEMINI_VISION`.

### Database (Drizzle + Appwrite)

- Schema in `db/schema.ts`; run `pnpm db:push` after changes.
- Queries via `db` from `db/index.ts` (Appwrite TablesDB adapter).
- **Race-safe quota:** Always use `lockLeadQuota(tx, userId)` inside a transaction when checking/creating runs.
- Free plan: 2 searches/day, 5 leads/search. Pro: 10 searches/day, 100 leads/search.

### Public-data safety (invariant)

- **Never** auto-post, auto-comment, auto-follow, or auto-DM.
- X DM queue: assistant drafts only; human must approve each send from their own signed-in X account on the Cloud Computer (daily cap).
- Cloud Computer: pauses on CAPTCHA/2FA/login walls and notifies the human.
- Email extraction only from visible text, `/contact`, `/about`, `/team`, or Hunter.io — never guess.

### Styling

- Tailwind CSS v4 + shadcn/ui.
- Use existing design tokens: `--primary` (emerald `#52e5ab`), `--background` (obsidian `#030605` in dark), `app-panel`, `app-stat`, `app-eyebrow`, `bg-sidebar`, `text-sidebar-foreground`, `border-sidebar-border`.
- **Landing page is dark-only**; app pages support both themes via `next-themes` (class strategy).
- No hard-coded colors like `bg-[#030605]` in app chrome — use semantic tokens.

### File organization

```
components/app/        # Dashboard & app-shell components
components/ui/         # shadcn primitives (do not modify directly)
lib/ai/                # Agents, prompts, tools (server-only)
lib/*.ts               # Business logic (auth, businesses, leads, plans)
app/(app)/             # Authenticated routes
app/(auth)/            # Public auth routes
app/api/               # Route handlers
```

---

## Pull request checklist

- [ ] `pnpm run verify` passes locally
- [ ] No new ESLint warnings or TypeScript errors
- [ ] Changes follow the coding conventions above
- [ ] Public-data safety invariants preserved
- [ ] New features have tests (add to `scripts/` if LLM-related)
- [ ] Documentation updated (README, inline comments, JSDoc)
- [ ] No hard-coded secrets or API keys
- [ ] PR description explains *what* and *why*, not just *how*

---

## Reporting issues

- **Bugs:** Use the GitHub issue template; include reproduction steps, expected vs actual, and logs.
- **Security:** See [SECURITY.md](SECURITY.md) — do not file public issues for vulnerabilities.
- **Feature requests:** Open a Discussion first to align on scope.

---

## Code of Conduct

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

---

## License

By contributing, you agree that your contributions will be licensed under the MIT License (see [LICENSE](LICENSE)).