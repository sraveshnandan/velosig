# Scout Distribution Plan — Achieving Rakazo-Grade Simplicity & Reach

## 1. The One Thing Scout Owns

Rakazo owns "the durable home of an AI teammate." Scout owns **the durable Run**: a persistent identity (business + query + cadence) whose discovered leads, drafts, enrichment trail, and alerts accumulate over time. Everything else (CRM, email, computer, LLM) is a provider behind a neutral contract.

## 2. Core Principles (Rakazo → Scout Mapping)

| Rakazo Principle | Scout Equivalent |
|---|---|
| Own one thing | Own the Run |
| Calm surface, rigorous underneath | Frontends express intent + render state; backend owns orchestration |
| Provider-neutral everything | LLM, email verifier, computer, CRM all behind adapters |
| Persistent teammates | Persistent Runs with scheduled re-runs |
| Work starts at once | In-process work + keyed backup job in same transaction |
| Clients never poll | SSE content-free signals |
| Trust is explicit | Business = authorization boundary; no auto-post |
| Ownership = portability | Full run-state export |
| One product across surfaces | Shared `packages/` for future clients |
| Migration safety | Deferred-drop discipline |

## 3. Architecture Target

```
packages/
  contracts/     # Zod schemas, provider descriptors, experiment keys
  persistence/   # Drizzle schema + migrations (deferred-drop)
  adapters/       # providers/<family>/<id>/  (llm, email, computer, crm)
  core/           # Run orchestration, quota locks, enrichment pipeline
  ui/             # shared components
app/              # Next.js 16 web client (thin)
```

## 4. Provider-Neutral Adapters

- `lib/ai/gemini.ts` → `packages/adapters/src/providers/llm/gemini/`
- Hunter.io → `packages/adapters/src/providers/email/hunter/`
- Computer → already pluggable; formalize descriptor + conformance test
- CRM (Smartlead/Instantly/HubSpot) → `packages/adapters/src/providers/crm/*`
- Each adapter: descriptor declaring capabilities; configured via shared connection settings, never per-provider env vars; offline conformance test.

## 5. Durable Run Model

- `runs` becomes the anchor: `(businessId, query, cadence, status, createdAt)`.
- Leads, drafts, alerts, enrichment trail all FK to `runId`.
- Re-running a query appends to the same run (idempotent by `(businessId, queryHash, day)`).
- Scheduled daily sweeps create/append to runs via cron → `revokeExpiredTrials`-style scheduler.

## 6. Work-Starts-At-Once Execution

- Do work in-process immediately after commit.
- In same transaction: record keyed backup job (`run-at = attempt timeout + margin`).
- On success: delete backup job.
- On clean failure: move job to now.
- Graphile Worker / CloudHike Jobs = durable backup only.
- Limit only the specific resource (quota lock); coordinate via Postgres transactions, leases, notifications.

## 7. No-Polling Realtime

- Leads table reads once.
- Server publishes content-free signal on narrow topic over SSE after write commits.
- Client re-reads on signal; reconnect/focus/foreground = catch-up.

## 8. Trust Boundaries

- Business = authorization boundary. Private chats, files, memory, computers, integrations never mix across businesses.
- Sharing a business transfers config only — not its computer, credentials, files, private memory, or history.
- Consequential actions (CRM push, DM send) follow owner approval mode; automated review that errors/unsure asks rather than acts.

## 9. Portability

- Full run-state export (leads + drafts + enrichment trail + alert history) as portable JSON.
- Self-hosted core must not depend on CloudHike/Appwrite for state recovery.
- Migrations keep working with previous release's code (deferred-drop discipline).

## 10. Migration Safety (Deferred-Drop)

- Migrations that drop columns/tables start with `-- deferred`.
- Dropped columns nullable/defaulted while waiting.
- Rename = add → backfill → switch → deferred drop.
- Code kept only for previous release carries `compat-shim(after vX.Y.Z)`.

## 11. Distribution Channels

- **Self-host (Docker)**: `install-images.sh`-style one-command bootstrap (like Rakazo). Preserves `.env` on rerun.
- **One-click deploys**: DigitalOcean / Railway / Render templates.
- **Desktop (Electron)**: hosts web UI; "This computer" runs server locally; "Existing instance" for remote.
- **Mobile (Expo)**: same API, native controls.
- **Marketing (apps/www)**: vendor-named comparison pages, 15+ languages.

## 12. UI Principles (Calm Surface)

- Chat/progress shows responses, progress, results, genuine help requests — never tool lifecycle.
- Remove explanatory copy; advanced capability appears progressively.
- Minimal ≠ unexplained: newcomer can tell what each control acts on; pickers carry labels; one job = one control kind; no raw ids on screen.
- Order lists by what matters most to users.
- Mobile: native controls wherever they exist.

## 13. Testing Discipline

- Tests deterministic + offline by default.
- Add a test only for behavior no existing test catches.
- Call functions directly instead of mocking modules.
- Don't test plain Zod/framework/runtime primitives with no custom logic.
- Process-starting tests in separate config.
- Judge natural-language output with LLM + versioned rubric, never keywords.
- Model-facing text in `*.prompt.ts` / `*.tool-definition.ts`; prompt change = general improvement, concise, nothing per-run added to cached prefix.

## 14. Enforcement (scripts/checks/)

Every new convention that can be checked mechanically → add a check under `scripts/checks/` instead of prose. CI runs: `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e` (CI only).

## 15. Execution Order (small verifiable units)

1. Provider-neutral LLM adapter (unblocks model choice) — 1 PR
2. Run-as-durable-identity refactor — 1 PR
3. In-process work + keyed backup job — 1 PR
4. SSE signals instead of polling — 1 PR
5. Deferred-drop migration discipline + lint check — 1 PR
6. Full run-state export — 1 PR
7. `scripts/checks/` enforcement layer — ongoing
8. Cross-surface `packages/` extraction — when second client needed

Each PR: one feature/fix, title + description for public reader, `## What / ## Why / ## Changes / ## Risk / ## Tested`, under ~350 words.
