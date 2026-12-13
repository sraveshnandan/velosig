# Contributing to Velosig

## Claim your month of Pro

Every pull request merged into `sraveshnandan/velosig` on `main` earns its author **one calendar month of hosted Velosig Pro**. Docs, tests, accessibility fixes and code all qualify. Ordinary review standards apply. No purchase, star or social post is required.

1. Once your PR merges, [create a hosted account](https://velosig.vercel.app/sign-up) if you need one.
2. [Email the maintainer](https://velosig.vercel.app/contact) from your account address. Include the merged PR URL and your GitHub handle. Keep your account email out of public issues and PRs.
3. The maintainer will confirm ownership with you on GitHub, apply the credit manually and confirm the expiry privately. Never share a password, authentication code or API key.

Each PR can be claimed once. Access starts at activation. Additional months extend existing temporary Pro access. If you already have ongoing Pro, the maintainer will reserve the credit until you can use it. There is no automatic renewal or charge. This reward applies to the hosted service. Self-hosting remains available under the [MIT license](LICENSE).

Maintainers can follow the [claim procedure](docs/contributor-rewards.md).

## Quick start

Use Node.js 24 and pnpm 10. Fork the repository, then replace `your-username` below.

```sh
git clone https://github.com/your-username/velosig.git
cd velosig
pnpm install --frozen-lockfile
pnpm test
```

For work that needs live data, use a **dedicated development project**. Follow the [Docker setup](docs/self-host.md) once to provision Appwrite. Before the first start, set a unique `AUTH_SECRET_KEY` in `.env.selfhost` so development and Docker share the same encryption key. Once the app is healthy, switch to the runtime key and run these commands from a fresh clone.

```sh
docker compose --env-file .env.selfhost -f compose.appwrite.yaml stop app
cp -n .env.selfhost .env.local
pnpm dev
```

Check any existing `.env.local` before starting. Next.js reads that file directly. Keep both local files private and never connect your development server to a production project.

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
# Includes dependency checks, unit and offline suites, lint, typecheck and production build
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

- Update `db/schema.ts` and check the generated TablesDB definitions with `node infra/appwrite-schema.mjs`. Include an upgrade path for existing projects. PostgreSQL Drizzle migrations do not update Appwrite.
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