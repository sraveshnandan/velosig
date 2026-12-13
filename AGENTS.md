<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Scout Agent Guidelines & Engineering Standards

## 1. Project Overview & Architecture
Scout is an autonomous AI Lead Generation & Intent Discovery Agent built with Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Drizzle ORM with PostgreSQL, and Google Gemini AI.

### Core Stack
- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Database:** PostgreSQL with Drizzle ORM (`db/schema.ts`, `db/index.ts`)
- **LLM Engine:** Google Gemini via OpenAI-compatible endpoint (`lib/ai/gemini.ts`), default model `gemini-3.8-flash`
- **Auth:** CloudHike Auth (`lib/auth.ts`, session cookies)
- **Background Jobs:** In-process `after()` in development; CloudHike Jobs in production (`lib/jobs/runner.ts`)
- **Cloud Computer:** CloudHike Linux desktop with Chrome for deep social search (`lib/computer/client.ts`)

---

## 2. Mandatory Coding Conventions & Invariants

### A. Next.js 16 Asynchronous Request APIs
- In Server Components, Server Actions, and Route Handlers, always `await cookies()` and `await headers()`.
- Route parameters are promises in Next.js 16: `const { id } = await params;`.
- Use `after()` from `next/server` for background execution that continues after returning an HTTP response.

### B. LLM Engine (Google Gemini)
- The platform uses **Google Gemini** via `lib/ai/gemini.ts`.
- **Do NOT** re-introduce Moonshot/Kimi API keys, endpoints, or SDKs.
- Environment variables: `GEMINI_API_KEY`, `GEMINI_BASE_URL`, `GEMINI_MODEL`, `GEMINI_TEMPERATURE`, `GEMINI_VISION`.
- When requesting structured JSON, use `geminiJson(schema, system, user)` with Zod schema validation.
- All AI utilities are strictly server-only (`import "server-only"`).

### C. Public Data & Read-Only Safety Rules
- **Never auto-post, auto-comment, auto-follow, or auto-DM.** All generated outreach is stored as drafts for human review.
- **The one exception is the X outreach queue** (`outreach_items`, `/outreach`): the assistant may *draft* personalized DMs, but a message is only sent after an explicit human approval, from the user's own signed-in X account on their Cloud Computer, one at a time, with a daily cap (`X_DM_DAILY_CAP`). Background tasks can never approve or send DMs (`approve_x_outreach` is excluded from the task toolset).
- The Cloud Computer agent (`lib/ai/computer-agent.ts`) operates under a strict click allowlist inside Chrome:
  - Allowed: Scrolling, going Back, clicking "Show more replies", "Load more comments", and post body text.
  - Forbidden: Any form inputs, messaging URLs, login inputs, Follow, Like, Reply, Repost, Connect, Message, Share.
- **Never attempt to defeat CAPTCHAs, 2FA, or login walls programmatically.** Use the Human-in-the-Loop mechanism: pause the agent loop, set `needsHuman = true`, and notify the user to take over the live preview.
- **Never guess or invent email addresses.** Extract only from visible text/bio, official `/contact`, `/about`, `/team` pages on verified company domains, or Hunter.io API.

### D. Race-Safe Quota Management
- Quota checks and run creations must be executed inside a database transaction holding a PostgreSQL advisory transaction lock:
  ```ts
  await lockLeadQuota(tx, userId);
  ```
- Free plan: 2 searches/day, 5 leads per search. Pro plan: 10 searches/day, unlimited leads per search (safety ceiling of 100 via `PRO_MAX_LEADS_PER_RUN`).

### E. Impeccable Skill — Mandatory for New Generation
- **Whenever generating something new with a user-visible/FE surface — new pages, components, dashboards, landing/marketing sections, forms, onboarding, empty states, redesigns, or design-system work — load and follow the `impeccable` skill before writing code.** It is installed globally for every agent at `~/.agents/skills/impeccable/` (source: `pbakaus/impeccable`, installed via `npx skills add pbakaus/impeccable -g`).
- This includes when the user does not explicitly name the skill: any "build/create/redesign/polish/audit this UI" request triggers it automatically.
- Backend-only changes (API routes, DB, jobs, agents with no UI surface) are exempt — the skill itself declares "Not for backend-only or non-UI tasks"; do not force UI patterns onto them.
- The skill never overrides §2C safety rules or §4 verification/gates: its output still goes through evidence/proof steps and the human confirmation gate before any push.

---

## 3. The 5 Core Services & Implementation Protocol

When implementing new features, refer to [PRD.md](file:///home/sarvesh/Projects/scout/PRD.md) and implement them according to the 5 progressive phases:

1. **Phase 1: Real-Time Speed-to-Lead Alerting:**
   - Webhook triggers for Slack, Discord, and Telegram when a lead with score $\ge 80$ is qualified.
2. **Phase 2: Anti-Shadowban Guard & Help-First Ghostwriting:**
   - Subreddit rule check + 90/10 community value prompt architecture.
3. **Phase 3: 1-Click Pipeline Sync & CRM Export:**
   - CSV/JSON download + 1-click push to Smartlead, Instantly, and HubSpot.
4. **Phase 4: Signal-Stacking & B2B De-Anonymization:**
   - Reverse-engineering social usernames to verified company decision-makers and domains.
5. **Phase 5: Cloud Computer Performance Optimization:**
   - Intelligent turn budgeting to stop immediately when lead cap is satisfied.

---

## 4. Verification Protocol Before Submitting Code

> ### ⛔ HUMAN CONFIRMATION GATE — HARD PUSH BLOCKER (check before EVERY push/PR)
>
> **Never push to the remote or create/update a pull request without the user's explicit confirmation in the current conversation. No exceptions.**
>
> - This applies to `git push`, `gh pr create`, `gh pr edit/merge/close`, and any other remote-mutating git/gh command against the main repository.
> - A previous approval never carries over: each push/PR needs its own fresh go-ahead from the user.
> - Before asking, present: the branch name, commits being pushed (`git log`), diff stat (`git diff --stat` vs. base), PR title/base/body if a PR is involved, and the verification results from steps 1–7 below.
> - Wait for an explicit go-ahead (e.g. "push it", "create the PR"). Silence, ambiguity, or "looks good" about the code does **not** count as push approval — ask plainly: "May I push this / create this PR?"
> - Local-only work (edits, local commits, running checks) is fine without asking. Remote writes are not.
> - This gate applies **in addition to** steps 1–7 below. Passing every check never overrides this gate: if confirmation was not given, do not push — stop and ask.

### Security leak gate — hard push blocker

Before every push or pull request targeting the main repository, run `pnpm run security:check` after the code and environment changes are complete. This command scans every tracked file for forbidden environment files, recognizable API-key and private-key patterns, then runs the production dependency audit at high severity. Do not push or create the PR if it fails. Remove the leak, rotate any exposed credential, or resolve any high or critical dependency advisory first. Record moderate advisories for follow-up. Never print secret values while investigating a failure.

The security check does not replace the full verification protocol. Run it as an additional gate before presenting the branch, commit list, diff stat and test results for the required human confirmation.

Use **`pnpm`** (never `npm`) for all package installs and scripts so local builds match Vercel's `pnpm` environment and keep `pnpm-lock.yaml` in sync. Never commit `package-lock.json`.

Before considering any task complete, you must run:
1. `pnpm run check:deps` — Confirms every imported package is declared in `package.json` and no `package-lock.json` exists.
2. `pnpm run lint` — Must exit with 0 errors and 0 warnings.
3. `pnpm run typecheck` (`npx tsc --noEmit`) — Must exit with 0 TypeScript compilation errors.
4. **Local Production Build Gate:** Always run `pnpm run build` locally and confirm it succeeds with 0 errors **before pushing any changes or creating any PR** to the main repository. (Or run `pnpm run verify` to execute all 4 checks in sequence.)
5. **End-to-End Runtime Verification:** Verify every modified flow against live endpoints/routes (including auth/session headers, OAuth/callback flows, database queries, and API routes) and confirm no existing functionality regresses. Never ship unverified code or rely on static checks alone.
6. **Affected-Endpoint Test Gate (hard push blocker):** Before pushing any changes or creating a PR, enumerate every endpoint affected by the current implementation — directly or indirectly — including:
   - route handlers under `app/api/**` that the diff adds, edits, or depends on,
   - server actions the changed UI calls,
   - auth/OAuth callback and webhook routes in the affected flow,
   - any database-backed read/write path those endpoints touch.
   Then start the app locally and exercise **each listed endpoint** with representative requests (signed-in and unauthenticated where applicable), asserting the expected status codes and response bodies. Confirm the same endpoints that worked before the change still work. **If any affected endpoint fails, regresses, or cannot be tested, do not push** — fix it or report the blocker explicitly. "All static checks passed" is not sufficient to push.
7. Keep all existing features intact when adding new capabilities.
