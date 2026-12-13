# Velosig

**Find people who are already asking for a product like yours.**

Velosig is an MIT-licensed buying-intent tool for founders, agencies and B2B teams. Give it your website. It looks for relevant public conversations, ranks them against your ideal customer profile and drafts a helpful response you can edit.

**[Try Velosig Cloud](https://velosig.vercel.app/sign-up)** · **[Self-host with Docker](#self-host-with-docker)** · [Product docs](https://velosig.vercel.app/docs) · [Contribute and earn Pro](#earn-a-month-of-pro)

[![CI](https://github.com/sraveshnandan/velosig/actions/workflows/ci.yml/badge.svg)](https://github.com/sraveshnandan/velosig/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-15803d)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/sraveshnandan/velosig?style=social)](https://github.com/sraveshnandan/velosig/stargazers)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)](https://www.typescriptlang.org/)

## What makes a good lead?

Imagine you sell an uptime monitor. A founder posts this question.

> Our status page said everything was fine during yesterday’s outage. We need an external check that can page the on-call engineer. What are other small teams using?

| What you review | Example result |
| --- | --- |
| Buying intent | **95/100** · A recent outage, a concrete requirement and a request for alternatives |
| Customer fit | **80/100** · A small team looking for external monitoring. Budget is unknown. |
| Priority | **89/100** · 60% intent + 40% fit |
| Suggested reply | “I’d run a check from outside your hosting provider and have it hit a real customer flow. Is the status page on the same infrastructure as your app?” |

This is a fictional example. In Velosig, open the original post, check the context and decide whether a reply would help. The score is a ranking aid, not a purchase probability.

[![Velosig homepage with links to start free or see a walkthrough](docs/readme-hero.png)](https://velosig.vercel.app/)

## Product demo

See Velosig find public buying signals, prioritize evidence, enrich contact context and prepare a human-reviewed response in under 35 seconds.

<video src="demo-output/velosig-demo-35s.mp4" poster="docs/readme-hero.png" controls muted playsinline preload="metadata" width="960">
  <a href="demo-output/velosig-demo-35s.mp4">Download the Velosig product demo</a>
</video>

If your GitHub viewer does not render the embedded player, [open the MP4 directly](demo-output/velosig-demo-35s.mp4).

## From a website to a shortlist

1. **Describe your customer.** Start with a website and review the inferred audience, pain points, competitors and search terms.
2. **Search public conversations.** Check Reddit, Hacker News, Bluesky, GitHub issues and the web. Optional cloud computer sessions extend coverage to sources such as X.
3. **Review the evidence.** Inspect the source, intent, fit and any public contact information. An email domain check alone cannot prove a mailbox exists.
4. **Act on the strongest matches.** Edit a reply, export CSV or JSON, set up alerts or schedule another search. Some workflows require Pro and a configured provider.

Velosig never automatically posts social replies or follows people. Sending a queued X DM requires individual approval from the connected account. **Email pipelines can send automatically when enabled.** Review your settings before connecting a sender.

## Choose how to run it

| | [Velosig Cloud](https://velosig.vercel.app/) | [Self-hosted app](docs/self-host.md) |
| --- | --- | --- |
| First step | [Create an account](https://velosig.vercel.app/sign-up) | Run one app container with Docker Compose |
| Who runs the app? | Velosig | You |
| Where does data live? | Managed service | Your Appwrite project, on Cloud or a compatible instance you run |
| Costs | [Hosted plans](https://velosig.vercel.app/pricing) | MIT-licensed code. Hosting, Appwrite, AI and optional providers may charge for usage. |

Free accounts get two searches per day and up to five leads per search. Pro gets ten searches per day, up to five active schedules and a default safety ceiling of 100 leads per search. Daily quotas reset at midnight UTC. The same plan logic runs in the container.

## Self-host with Docker

During the private preview you need repository access to clone the source. You also need Docker with Compose and a **new, dedicated [Appwrite project](https://cloud.appwrite.io/)**. The container uses Appwrite Auth, TablesDB and Storage. For AI profiling and searches, also supply a [Gemini API key](https://aistudio.google.com/apikey).

```sh
git clone https://github.com/sraveshnandan/velosig.git
cd velosig
cp .env.selfhost.example .env.selfhost
```

Fill in `APPWRITE_ENDPOINT` (including `/v1`), `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY` and `GEMINI_API_KEY` in `.env.selfhost`. Give the server key the [first-run scopes](docs/self-host.md#1-create-an-appwrite-project). Keep this file private.

```sh
docker compose --env-file .env.selfhost -f compose.appwrite.yaml up --build -d --wait
```

Open [localhost:3000/sign-up](http://localhost:3000/sign-up). First startup builds from source, creates missing tables, indexes and a private storage bucket, and persists an encryption key in a Docker volume. You can sign in with email and password. Google OAuth, a separate PostgreSQL server and a cloud computer are unnecessary for this setup.

**Self-hosting is in preview.** Before using real customer data, follow the [first-run checks](docs/self-host.md#3-check-the-installation), switch to a runtime key and [back up your instance](docs/self-host.md#configuration-and-operations).

## Integrations

| Job | Options |
| --- | --- |
| Profile a business and qualify leads | Gemini, with optional Cerebras fallback |
| Extend search and contact research | Tavily, SearXNG, Hunter and optional cloud computer sessions |
| Receive alerts | Slack and Discord webhooks, Telegram through pipelines |
| Move results into your workflow | CSV and JSON exports. Smartlead, Instantly and webhook adapters are available in the export action. |
| Send email | Resend or SendGrid when configured |

See the [configuration reference](docs/self-host.md#configuration-and-operations) for prerequisites and limitations. The [product roadmap](PRD.md) includes work in progress, including broader CRM sync.

## Earn a month of Pro

**Each pull request merged into `main` earns its author one calendar month of hosted Velosig Pro.** Documentation, tests and bug fixes count. You can contribute without a paid account or a GitHub star.

[Find a starter issue](https://github.com/sraveshnandan/velosig/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) · [Read the contribution guide and claim your month](CONTRIBUTING.md#claim-your-month-of-pro) · [Report a bug](https://github.com/sraveshnandan/velosig/issues/new/choose)

## Develop locally

Use Node.js 24 and pnpm 10. Follow the [development setup](CONTRIBUTING.md#quick-start) to connect an isolated Appwrite project.

```sh
pnpm install --frozen-lockfile
pnpm dev
# Before opening a pull request
pnpm run verify
```

The app uses Next.js 16, React 19, TypeScript and Tailwind CSS. [Routes](app) call [server modules](lib) for discovery, scoring and outreach. [The data adapter](db/appwrite-db.ts) maps the [Drizzle schema](db/schema.ts) to Appwrite TablesDB. [Jobs](lib/jobs/runner.ts) run in-process by default, with optional Appwrite Functions dispatch.

[MIT license](LICENSE) · [Security reporting](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Contact](https://velosig.vercel.app/contact)
