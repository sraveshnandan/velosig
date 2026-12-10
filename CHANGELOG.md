# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- On-demand draft generation for leads saved before the writing phase (`/api/leads/[id]/drafts`)
- "Write drafts" button in lead modal for draftless leads
- `SCOPE_GUIDANCE` moved to `lib/ai/lead-common.ts` for shared search/draft prompts
- Sign-in / sign-up pages redesigned to match landing page obsidian/emerald theme
- In-app 404 page for missing lead runs (instead of generic error screen)
- Business analysis browser-render fallback via `r.jina.ai` for JS-rendered sites

### Fixed
- Light-mode dashboard sidebar now uses semantic tokens (`bg-sidebar`, `text-sidebar-foreground`, `border-sidebar-border`) instead of hard-coded dark colors
- Business switcher trigger contrast in light mode
- Section borders (`border-border`) across dashboard, marketplace, pipelines
- Run detail page 500 on missing runs → proper 404 + in-app not-found
- Appwrite DB adapter aggregate detection for nested table selections (`{ run: leadRuns }`)

### Security
- Verified no hardcoded secrets in source tree
- Audit: only transitive dev-dependency vulnerability (`cross-spawn` in shadcn CLI, Windows-only)

---

## [0.9.0] - 2026-12-08

### Added
- **Phase 1:** Real-time Slack/Discord/Telegram alerts on leads ≥80 score
- **Phase 2:** Anti-shadowban guard — subreddit rule check + 90/10 help-first ghostwriting
- **Phase 3:** 1-click CSV/JSON export + Smartlead / Instantly / HubSpot pipeline sync
- **Phase 4:** B2B de-anonymization — social handle → GitHub bio → company `/team` → Hunter.io MX
- **Phase 5:** Cloud Computer turn budgeting — stops immediately when lead cap satisfied
- Competitor engager tracking (Pro only)
- Scheduled recurring runs (Pro only)
- Business switcher in sidebar with quota display
- Assistant chat with BYOK model support + platform fallback
- Pipeline manager with step templates and metrics
- Marketplace: AI model keys, Resend, SendGrid, Smartlead, Instantly, HubSpot integrations

### Changed
- Landing page: GenAI-exact hero with Three.js MacBook Pro scroll stage
- Dashboard: `app-panel`, `app-stat`, `app-eyebrow` design primitives
- Sidebar/nav: semantic tokens for light/dark theme support
- Pricing page: dark-only, comparison table, Pro request flow
- Auth: CloudHike session cookies, Google OAuth, dev 1-click sign-in

### Fixed
- Quota race conditions via PostgreSQL advisory locks
- Deep search web-phase timeout handling
- Email verification caching and confidence scoring

---

## [0.8.0] - 2026-11-20

### Added
- Lead runs: Quick search (web only) + Deep search (web + Cloud Computer)
- Intent + fit scoring (0–100) with typed buying signals
- Lead status workflow: New → Contacted → Replied / Ignored
- Outreach audit trail & activity timeline per lead
- Cloud Computer Co-Pilot: live preview + clipboard draft copy
- Business onboarding: URL → ICP extraction → keyword/competitor generation

### Changed
- Migrated from Moonshot/Kimi to Google Gemini (OpenAI-compatible)
- Drizzle ORM with Appwrite TablesDB adapter
- In-process job runner (`after()`) for dev; CloudHike Jobs for prod

---

## [0.7.0] - 2026-10-15

### Added
- Initial dashboard with leads table, scoring, basic drafts
- Business CRUD + switcher
- Google OAuth + email/password auth via Appwrite
- Basic landing page + pricing page

---

## [0.6.0] - 2026-09-20

### Added
- Project scaffold: Next.js 15, React 18, Tailwind, shadcn/ui
- Appwrite schema: users, businesses, leads, runs
- Dev environment with mock leads

---

## Migration Notes

### Upgrading to 0.9.x

1. **Environment variables:** Add `HUNTER_API_KEY` for email verification; `CLOUDHIKE_API_KEY` for deep searches.
2. **Database:** Run `pnpm db:push` to create new columns (`drafts.safetyTip`, `drafts.bansLinks`, `drafts.bansPromotion`, `drafts.deanonTrail`, `lead_runs.notice`, `lead_runs.needsHuman`).
3. **Quota:** Free plan now 2 searches/day / 5 leads; Pro 10 searches/day / 100 leads.
4. **Theme:** App pages now support light mode; landing & pricing remain dark-only.

---

## Release Process

1. `main` is always deployable.
2. Version bump: `pnpm version patch|minor|major` (updates `package.json` + git tag).
3. `pnpm run verify` must pass.
4. Push tag → GitHub Actions builds Docker image + deploys to Vercel.
5. Changelog entry added under `## [X.Y.Z] - YYYY-MM-DD`.